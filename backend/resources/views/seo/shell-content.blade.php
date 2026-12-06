<main class="mx-auto max-w-2xl space-y-4 p-6">
    <h1 class="text-2xl font-bold">{{ $ogTitle }}</h1>
    @if (! empty($ogImage))
        <img src="{{ asset($ogImage) }}" alt="{{ $ogImageAlt }}" class="max-h-80 max-w-full rounded object-contain">
    @endif
    <p class="whitespace-pre-line">{{ trim($shellText ?? '') !== '' ? $shellText : $ogDescription }}</p>

    @if (isset($shellQuestions) && $shellQuestions->isNotEmpty())
        <section>
            <h2 class="text-xl font-semibold">{{ __('messages.seo.questions') }}</h2>
            <dl class="space-y-3">
                @foreach ($shellQuestions as $question)
                    <div>
                        <dt class="whitespace-pre-line font-semibold">{{ $question->question }}</dt>
                        <dd class="whitespace-pre-line">
                            @if ($question->isAnswered())
                                {{ $question->answer }}
                            @else
                                {{ __('messages.seo.awaiting_answer') }}
                            @endif
                        </dd>
                    </div>
                @endforeach
            </dl>
        </section>
    @endif

    @if (! empty($shellLinks))
        <ul class="list-disc space-y-1 pl-5">
            @foreach ($shellLinks as $link)
                <li><a class="underline" href="{{ $link['href'] }}">{{ $link['label'] }}</a></li>
            @endforeach
        </ul>
    @endif
</main>
