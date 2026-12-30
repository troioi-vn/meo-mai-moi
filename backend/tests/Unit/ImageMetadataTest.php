<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Support\Media\ImageMetadata;
use Intervention\Image\Drivers\Gd\Driver;
use Intervention\Image\ImageManager;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use RuntimeException;

/**
 * The fixtures carry invented GPS coordinates, an owner name, a serial number
 * and (all but the GIF) orientation 6. located.jpg also has IPTC, a comment,
 * a thumbnail, a colour profile, and a second photo appended after its end.
 */
class ImageMetadataTest extends TestCase
{
    #[DataProvider('fixtures')]
    public function test_it_removes_metadata_and_keeps_the_picture(string $name): void
    {
        $before = self::fixture($name);
        $image = new ImageMetadata($before);

        $this->assertTrue($image->hadLocation);
        $this->assertStringContainsString('GPS', $before);
        foreach (['GPS', 'Test_Owner', 'SERIAL', 'TestCam', 'Testville', 'xmpmeta', 'ftypmp42'] as $needle) {
            $this->assertStringNotContainsString($needle, $image->stripped);
        }
        $this->assertSame(self::pixels($before), self::pixels($image->stripped));

        $again = new ImageMetadata($image->stripped);
        $this->assertSame($image->stripped, $again->stripped);
        $this->assertFalse($again->hadLocation);
    }

    /** @return iterable<string, array{string}> */
    public static function fixtures(): iterable
    {
        foreach (['located.jpg', 'located.png', 'located.gif', 'located.webp'] as $name) {
            yield $name => [$name];
        }
    }

    public function test_a_rotated_jpeg_keeps_only_its_orientation_and_color_profile(): void
    {
        $stripped = (new ImageMetadata(self::fixture('located.jpg')))->stripped;

        $exif = exif_read_data('data://image/jpeg;base64,'.base64_encode($stripped), null, true);
        $this->assertSame(['Orientation' => 6], $exif['IFD0']);
        $this->assertArrayNotHasKey('GPS', $exif);
        $this->assertArrayNotHasKey('EXIF', $exif);
        $this->assertArrayNotHasKey('THUMBNAIL', $exif);
        $this->assertStringContainsString("ICC_PROFILE\0", $stripped);
        $this->assertSame(1, substr_count($stripped, "\xFF\xD9"));

        // 120x80 on disk, shown as 80x120 with the red corner at the top right.
        $shown = (new ImageManager(new Driver))->decodeBinary($stripped);
        $this->assertSame([80, 120], [$shown->width(), $shown->height()]);
        $this->assertGreaterThan(200, $shown->colorAt(70, 10)->channels()[0]->value());
    }

    public function test_png_and_webp_keep_their_orientation(): void
    {
        // The tag, then its value: orientation 6 as a big-endian SHORT.
        $tag = "\x01\x12\x00\x03\x00\x00\x00\x01\x00\x06";

        $this->assertStringContainsString($tag, (new ImageMetadata(self::fixture('located.png')))->stripped);
        $this->assertStringContainsString($tag, (new ImageMetadata(self::fixture('located.webp')))->stripped);
    }

    public function test_an_animated_gif_stays_animated(): void
    {
        $stripped = (new ImageMetadata(self::fixture('located.gif')))->stripped;

        $this->assertStringContainsString('NETSCAPE2.0', $stripped);
        $this->assertSame(2, substr_count($stripped, "\x21\xF9\x04"));
    }

    public function test_images_we_generate_are_already_clean(): void
    {
        $gd = imagecreatetruecolor(40, 30);
        foreach (['imagejpeg', 'imagepng', 'imagegif', 'imagewebp'] as $encode) {
            ob_start();
            $encode($gd);
            $bytes = (string) ob_get_clean();

            $this->assertSame($bytes, (new ImageMetadata($bytes))->stripped, $encode);
        }
    }

    public function test_a_photo_cut_off_mid_transfer_still_loses_its_metadata(): void
    {
        foreach (['located.jpg' => 6000, 'located.png' => -20, 'located.webp' => -10] as $name => $length) {
            $stripped = (new ImageMetadata(substr(self::fixture($name), 0, $length)))->stripped;

            $this->assertStringNotContainsString('Test_Owner', $stripped);
            $this->assertStringNotContainsString('GPS', $stripped);
            $this->assertSame($stripped, (new ImageMetadata($stripped))->stripped);
        }
    }

    public function test_a_jfif_thumbnail_and_a_comment_posing_as_gds_are_dropped(): void
    {
        $gd = imagecreatetruecolor(40, 30);
        ob_start();
        imagejpeg($gd);
        $jpeg = (string) ob_get_clean();
        $this->assertSame("\xFF\xE0\0\x10JFIF", substr($jpeg, 2, 8));

        $header = substr($jpeg, 6, 12);
        $thumbnail = str_repeat('RGB', 4);
        $comment = 'CREATOR: gd-jpeg v1.0 at GPSLatitude 1.5';
        $dirty = "\xFF\xD8\xFF\xE0".pack('n', 16 + strlen($thumbnail)).$header."\x02\x02".$thumbnail
            ."\xFF\xFE".pack('n', 2 + strlen($comment)).$comment.substr($jpeg, 20);

        $this->assertSame($jpeg, (new ImageMetadata($dirty))->stripped);
    }

    public function test_odd_but_viewable_phone_files_are_accepted(): void
    {
        $jpeg = self::fixture('located.jpg');
        $insert = static fn (string $bytes): string => substr($jpeg, 0, 2).$bytes.substr($jpeg, 2);
        $files = [
            'motion photo: a video after the picture' => $jpeg."\0\0\0\x18ftypmp42 GPSLatitude",
            'ultra HDR: a gain map after the picture' => $insert("\xFF\xE2\0\x0AMPF\0MM\0*").$jpeg,
            'padding between segments' => $insert("\xFF\xFF"),
            'unreadable EXIF' => $insert("\xFF\xE1\0\x10Exif\0\0II*\0\xFF\xFF\xFF\x7F"),
        ];

        foreach ($files as $name => $bytes) {
            $stripped = (new ImageMetadata($bytes))->stripped;
            $this->assertSame(self::pixels($jpeg), self::pixels($stripped), $name);
            $this->assertStringNotContainsString('GPS', $stripped, $name);
        }
    }

    public function test_a_file_without_a_picture_is_refused(): void
    {
        $this->expectException(RuntimeException::class);

        new ImageMetadata("\xFF\xD8\xFF\xE1\x00\x10Exif\0\0 broken");
    }

    private static function fixture(string $name): string
    {
        return (string) file_get_contents(__DIR__.'/../Fixtures/images/'.$name);
    }

    private static function pixels(string $bytes): string
    {
        $image = imagecreatefromstring($bytes);
        imagesavealpha($image, true);
        ob_start();
        imagepng($image);

        return md5((string) ob_get_clean());
    }
}
