<?php

declare(strict_types=1);

namespace App\Filament\Widgets;

use App\Models\Notification;
use Filament\Actions\Action;
use Filament\Tables;
use Filament\Tables\Table;
use Filament\Widgets\TableWidget as BaseWidget;

class EmailFailureAnalysisWidget extends BaseWidget
{
    protected static ?string $heading = 'Recent Email Failures';

    protected static ?int $sort = 7;

    protected int|string|array $columnSpan = 'full';

    public static function canView(): bool
    {
        return Notification::query()->failed()->where('created_at', '>=', now()->subDays(7))->exists();
    }

    public function table(Table $table): Table
    {
        return $table
            ->query(
                Notification::query()
                    ->failed()
                    ->where('created_at', '>=', now()->subDays(7))
                    ->orderBy('failed_at', 'desc')
            )
            ->columns([
                Tables\Columns\TextColumn::make('user.name')
                    ->label('Recipient')
                    ->searchable()
                    ->sortable(),

                Tables\Columns\TextColumn::make('type_display')
                    ->label('Type')
                    ->badge()
                    ->color(fn ($state) => match ($state) {
                        'Placement Request' => 'primary',
                        'Transfer Request' => 'warning',
                        'Transfer Accepted', 'Handover Completed', 'Profile Approved' => 'success',
                        'Transfer Rejected', 'Profile Rejected' => 'danger',
                        'Handover Scheduled' => 'info',
                        'Review Received' => 'indigo',
                        'System Announcement' => 'gray',
                        default => 'gray',
                    }),

                Tables\Columns\TextColumn::make('failure_reason')
                    ->label('Failure Reason')
                    ->limit(50)
                    ->tooltip(function (Tables\Columns\TextColumn $column): ?string {
                        $state = $column->getState();
                        if (! $state || strlen($state) <= 50) {
                            return null;
                        }

                        return $state;
                    })
                    ->searchable(),

                Tables\Columns\TextColumn::make('failed_at')
                    ->label('Failed At')
                    ->dateTime()
                    ->sortable(),

                Tables\Columns\TextColumn::make('created_at')
                    ->label('Created At')
                    ->dateTime()
                    ->sortable(),
            ])
            ->actions([
                Action::make('view_details')
                    ->label('View')
                    ->icon('heroicon-o-eye')
                    ->url(
                        fn (Notification $record): string => route('filament.admin.resources.notifications.view', $record)
                    ),
            ])
            ->defaultPaginationPageOption(10)
            ->poll('30s');
    }
}
