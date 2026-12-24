@extends('emails.notifications.layout')

@section('content')
    <h1>{{ __('messages.emails.vaccination_reminder.title') }}</h1>
    <p>{{ __('messages.emails.common.hello', ['name' => $user->name ?? __('messages.emails.common.someone')]) }}</p>

    @if(count($vaccination_dates ?? []) > 1)
        @foreach($groups as $group)
            <p>
                <strong>{{ $group['name'] }}</strong>
                @foreach($group['items'] as $item)
                    <br>{{ $item }}
                @endforeach
            </p>
        @endforeach
    @else
        <p>{{ $body ?? __('messages.emails.vaccination_reminder.due_soon_without_pet', ['vaccine' => $vaccine_name ?? __('messages.emails.common.a_vaccine')]) }}</p>
    @endif

    <div style="text-align: center">
        <a href="{{ $actionUrl }}" class="action-button" style="color: #ffffff !important;">{{ $link_label ?? __('messages.emails.common.view_pet') }}</a>
    </div>
@endsection
