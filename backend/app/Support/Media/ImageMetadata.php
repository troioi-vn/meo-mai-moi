<?php

declare(strict_types=1);

namespace App\Support\Media;

use RuntimeException;

/**
 * Removes embedded metadata from JPEG, PNG, GIF and WebP files without
 * re-encoding them: the compressed picture is copied byte for byte.
 *
 * What stays is what changes how the picture looks: colour profile and colour
 * space, transparency, animation, and the EXIF orientation, rewritten as a tag
 * of its own. The rest goes: EXIF, XMP, IPTC, comments, maker data, and
 * anything after the end of the image, where phones append video clips and
 * extra pictures that carry their own metadata.
 *
 * Stripping an already stripped file returns the same bytes.
 */
final class ImageMetadata
{
    private const PNG_SIGNATURE = "\x89PNG\r\n\x1a\n";

    /** Ancillary PNG chunks that affect rendering. Critical chunks always stay. */
    private const PNG_KEEP = [
        'tRNS', 'cHRM', 'gAMA', 'iCCP', 'sBIT', 'sRGB', 'cICP', 'mDCV', 'cLLI',
        'bKGD', 'pHYs', 'acTL', 'fcTL', 'fdAT',
    ];

    private const GIF_KEEP_APPLICATIONS = ['NETSCAPE2.0', 'ANIMEXTS1.0', 'ICCRGBG1012'];

    private const WEBP_KEEP = ['VP8X', 'VP8 ', 'VP8L', 'ALPH', 'ANIM', 'ANMF', 'ICCP'];

    private const GD_COMMENT = '/\ACREATOR: gd-jpeg v[\d.]+ \(using IJG JPEG v\d+\), (default quality|quality = \d+)\n\z/';

    private const TAG_ORIENTATION = 0x0112;

    private const TAG_GPS = 0x8825;

    /** The input without its metadata. */
    public readonly string $stripped;

    /** Whether readable EXIF or XMP in the input had location tags. Reporting only. */
    public private(set) bool $hadLocation = false;

    private ?int $orientation = null;

    /**
     * @throws RuntimeException when the file is too broken to tell picture from metadata
     */
    public function __construct(string $bytes)
    {
        $this->stripped = match (self::format($bytes)) {
            'jpeg' => $this->jpeg($bytes),
            'png' => $this->png($bytes),
            'gif' => $this->gif($bytes),
            'webp' => $this->webp($bytes),
            default => throw new RuntimeException('Not a JPEG, PNG, GIF or WebP file.'),
        };
    }

    /**
     * @param  string  $head  the file, or at least its first 12 bytes
     */
    public static function supports(string $head): bool
    {
        return self::format($head) !== null;
    }

    private static function format(string $head): ?string
    {
        return match (true) {
            str_starts_with($head, "\xFF\xD8\xFF") => 'jpeg',
            str_starts_with($head, self::PNG_SIGNATURE) => 'png',
            str_starts_with($head, 'GIF8') => 'gif',
            str_starts_with($head, 'RIFF') && substr($head, 8, 4) === 'WEBP' => 'webp',
            default => null,
        };
    }

    private function jpeg(string $bytes): string
    {
        $jfif = '';
        $body = '';
        $inScan = false;
        $position = 2;

        while (preg_match('/\xFF+([^\x00\xFF])/', $bytes, $match, PREG_OFFSET_CAPTURE, $position) === 1) {
            $marker = ord($match[1][0]);
            $start = $match[0][1];
            $end = $match[1][1] + 1;

            // Inside scan data only these end it; restart markers and damage do not.
            $endsScan = $marker >= 0xE0 || in_array($marker, [0xC4, 0xD9, 0xDA, 0xDB, 0xDC, 0xDD], true);
            if ($inScan && ! $endsScan) {
                $body .= substr($bytes, $position, $end - $position);
                $position = $end;

                continue;
            }
            if ($inScan) {
                $body .= substr($bytes, $position, $start - $position);
            }
            if ($marker === 0xD9) {
                return $this->jpegResult($jfif, $body."\xFF\xD9", $inScan);
            }

            $length = $end + 2 <= strlen($bytes) ? self::uint($bytes, $end, 2) : 0;
            if ($length < 2 || $end + $length > strlen($bytes)) {
                // Cut off inside a segment: nothing after it can be shown.
                return $this->jpegResult($jfif, $body, $inScan);
            }
            $segment = "\xFF".chr($marker).substr($bytes, $end, $length);
            $payload = substr($segment, 4);
            $position = $end + $length;
            $inScan = $inScan || $marker === 0xDA;

            if ($marker === 0xE0 && str_starts_with($payload, "JFIF\0")) {
                // Version, units and density only: the rest is a thumbnail.
                $jfif = $jfif ?: "\xFF\xE0\0\x10".substr(str_pad($payload, 12, "\0"), 0, 12)."\0\0";
            } elseif ($this->keepsJpegSegment($marker, $payload)) {
                $body .= $segment;
            } else {
                $this->noteLocationInText($payload);
                if ($marker === 0xE1 && str_starts_with($payload, "Exif\0")) {
                    $this->readTiff(substr($payload, 6));
                }
            }
        }

        // No end marker: browsers still show what is there, so keep it all.
        return $this->jpegResult($jfif, $inScan ? $body.substr($bytes, $position) : $body, $inScan);
    }

    private function keepsJpegSegment(int $marker, string $payload): bool
    {
        return match (true) {
            $marker === 0xE2 => str_starts_with($payload, "ICC_PROFILE\0"),
            // Says how CMYK and RGB data is encoded; without it colours invert.
            $marker === 0xEE => str_starts_with($payload, 'Adobe'),
            // GD's own signature, on every conversion we generate.
            $marker === 0xFE => preg_match(self::GD_COMMENT, $payload) === 1,
            default => $marker < 0xE0 || $marker > 0xEF,
        };
    }

    private function jpegResult(string $jfif, string $body, bool $hasScan): string
    {
        if (! $hasScan) {
            throw new RuntimeException('The JPEG has no image data.');
        }

        $exif = '';
        if ($this->orientation !== null) {
            $payload = "Exif\0\0".$this->orientationTiff();
            $exif = "\xFF\xE1".pack('n', strlen($payload) + 2).$payload;
        }

        return "\xFF\xD8".$jfif.$exif.$body;
    }

    private function png(string $bytes): string
    {
        $header = '';
        $body = '';
        $hasData = false;
        $position = 8;

        while ($position + 8 <= strlen($bytes)) {
            $length = self::uint($bytes, $position, 4);
            $type = substr($bytes, $position + 4, 4);
            $chunk = substr($bytes, $position, $length + 12);
            $position += $length + 12;
            $data = substr($chunk, 8, $length);
            $isCritical = ($type[0] & "\x20") === "\0";

            if ($header === '') {
                if ($type !== 'IHDR') {
                    break;
                }
                $header = $chunk;
            } elseif ($isCritical || in_array($type, self::PNG_KEEP, true)) {
                $body .= $chunk;
                $hasData = $hasData || $type === 'IDAT';
            } elseif ($type === 'eXIf') {
                $this->readTiff($data);
            } else {
                $this->noteLocationInText($data);
            }
            if ($type === 'IEND') {
                break;
            }
        }

        if (! $hasData) {
            throw new RuntimeException('The PNG has no image data.');
        }

        $exif = '';
        if ($this->orientation !== null) {
            $tiff = $this->orientationTiff();
            $exif = pack('N', strlen($tiff)).'eXIf'.$tiff.pack('N', crc32('eXIf'.$tiff));
        }

        return self::PNG_SIGNATURE.$header.$exif.$body;
    }

    private function gif(string $bytes): string
    {
        $size = strlen($bytes);
        $position = $size < 13 ? $size : 13 + self::gifColorTableSize(ord($bytes[10]));
        $out = substr($bytes, 0, $position);
        $hasImage = false;

        while ($position < $size) {
            $start = $position;
            $kind = ord($bytes[$position]);
            $label = ord($bytes[$position + 1] ?? "\0");
            if ($kind === 0x3B) {
                $out .= "\x3B";
                break;
            }
            if ($kind === 0x2C && $position + 10 < $size) {
                $blocks = $position + 11 + self::gifColorTableSize(ord($bytes[$position + 9]));
                $keep = $hasImage = true;
            } elseif ($kind === 0x21) {
                $blocks = $position + 2;
                $keep = match ($label) {
                    0xFE => false,
                    0xFF => in_array(substr($bytes, $position + 3, 11), self::GIF_KEEP_APPLICATIONS, true),
                    default => true,
                };
            } else {
                // Not a block: decoders stop here too.
                break;
            }

            $position = self::gifSubBlocksEnd($bytes, $blocks);
            $block = substr($bytes, $start, $position - $start);
            if ($keep) {
                $out .= $block;
            } else {
                $this->noteLocationInText($block);
            }
        }

        if (! $hasImage) {
            throw new RuntimeException('The GIF has no image data.');
        }

        return $out;
    }

    private static function gifColorTableSize(int $flags): int
    {
        return ($flags & 0x80) !== 0 ? 3 * (2 << ($flags & 0x07)) : 0;
    }

    private static function gifSubBlocksEnd(string $bytes, int $position): int
    {
        $size = strlen($bytes);
        while ($position < $size && $bytes[$position] !== "\0") {
            $position += ord($bytes[$position]) + 1;
        }

        return min($position + 1, $size);
    }

    private function webp(string $bytes): string
    {
        $extended = '';
        $body = '';
        $hasImage = false;
        $position = 12;

        while ($position + 8 <= strlen($bytes)) {
            $type = substr($bytes, $position, 4);
            /** @var array{1: int} $length */
            $length = unpack('V', $bytes, $position + 4);
            $padded = $length[1] + ($length[1] & 1);
            $chunk = substr($bytes, $position, 8 + $padded);
            $position += 8 + $padded;

            if ($type === 'VP8X' && strlen($chunk) === 18) {
                $extended = $chunk;
            } elseif (in_array($type, self::WEBP_KEEP, true)) {
                $body .= $chunk;
                $hasImage = $hasImage || in_array($type, ['VP8 ', 'VP8L', 'ANMF'], true);
            } elseif ($type === 'EXIF') {
                $data = substr($chunk, 8, $length[1]);
                $this->readTiff(str_starts_with($data, "Exif\0") ? substr($data, 6) : $data);
            } else {
                $this->noteLocationInText($chunk);
            }
        }

        if (! $hasImage) {
            throw new RuntimeException('The WebP has no image data.');
        }

        if ($extended !== '') {
            // Flags: 0x08 announces an EXIF chunk, 0x04 an XMP one.
            $flags = ord($extended[8]) & ~0x0C;
            if ($this->orientation !== null) {
                $flags |= 0x08;
                $tiff = $this->orientationTiff();
                $body .= 'EXIF'.pack('V', strlen($tiff)).$tiff;
            }
            $extended[8] = chr($flags);
        }

        return 'RIFF'.pack('V', 4 + strlen($extended) + strlen($body)).'WEBP'.$extended.$body;
    }

    /**
     * Reads orientation and the presence of location from the first EXIF directory.
     */
    private function readTiff(string $tiff): void
    {
        $order = substr($tiff, 0, 2);
        if (strlen($tiff) < 8 || ! in_array($order, ['II', 'MM'], true)) {
            return;
        }
        $little = $order === 'II';
        $directory = self::uint($tiff, 4, 4, $little);
        if ($directory + 2 > strlen($tiff)) {
            return;
        }

        $entries = self::uint($tiff, $directory, 2, $little);
        for ($index = 0; $index < $entries; $index++) {
            $entry = $directory + 2 + $index * 12;
            if ($entry + 12 > strlen($tiff)) {
                return;
            }
            $tag = self::uint($tiff, $entry, 2, $little);
            if ($tag === self::TAG_GPS) {
                $this->hadLocation = true;
            } elseif ($tag === self::TAG_ORIENTATION) {
                $value = self::uint($tiff, $entry + 8, 2, $little);
                // 1 is upright, the same as having no tag.
                if ($value >= 2 && $value <= 8) {
                    $this->orientation ??= $value;
                }
            }
        }
    }

    /** An EXIF block whose only entry is the orientation. */
    private function orientationTiff(): string
    {
        return "MM\0*".pack('NnnnNnnN', 8, 1, self::TAG_ORIENTATION, 3, 1, $this->orientation, 0, 0);
    }

    private function noteLocationInText(string $data): void
    {
        $this->hadLocation = $this->hadLocation || str_contains($data, 'GPSLatitude');
    }

    private static function uint(string $bytes, int $offset, int $size, bool $little = false): int
    {
        $part = substr($bytes, $offset, $size);

        return (int) hexdec(bin2hex($little ? strrev($part) : $part));
    }
}
