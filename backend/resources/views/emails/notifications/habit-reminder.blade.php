@extends('emails.notifications.layout')

@section('content')
<p>{{ __('messages.emails.habit_reminder.intro', ['habit' => $habit_name ?? __('messages.habits.default_name'), 'date' => \Carbon\Carbon::parse($date ?? 'today')->locale(app()->getLocale())->isoFormat('ll')]) }}</p>

@if(!empty($actionUrl))
<p><a href="{{ $actionUrl }}">{{ __('messages.habits.open_habit') }}</a></p>
@endif
@endsection
