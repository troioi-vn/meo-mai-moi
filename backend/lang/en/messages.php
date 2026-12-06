<?php

declare(strict_types=1);

return [
    'sharing' => ['user_not_suggested' => 'This person is no longer available as a suggestion.'],
    'enums' => [
        'placement_request_type' => [
            'foster_paid' => 'Foster (Paid)',
            'foster_free' => 'Foster (Free)',
            'permanent' => 'Permanent',
            'pet_sitting' => 'Pet Sitting',
        ],
        'placement_request_status' => [
            'open' => 'Open',
            'fulfilled' => 'Fulfilled',
            'pending_transfer' => 'Pending transfer',
            'active' => 'Active',
            'finalized' => 'Finalized',
            'expired' => 'Expired',
            'cancelled' => 'Cancelled',
        ],
    ],

    /*
    |--------------------------------------------------------------------------
    | General Messages
    |--------------------------------------------------------------------------
    */
    'success' => 'Operation completed successfully.',
    'error' => 'An error occurred.',
    'not_found' => 'Resource not found.',
    'unauthorized' => 'You are not authorized to perform this action.',
    'forbidden' => 'Access forbidden.',
    'unauthenticated' => 'Unauthenticated.',
    'idempotency' => [
        'unauthenticated' => 'An idempotency key requires an authenticated user.',
        'conflict' => 'This idempotency key was already used with a different request.',
        'in_progress' => 'A request with this idempotency key is still being processed. Retry later.',
    ],
    'offline' => [
        'version_conflict' => 'This record changed on the server since your offline edit. Review the conflict before syncing again.',
    ],
    'image_preview' => '📷 Image',

    /*
    |--------------------------------------------------------------------------
    | Auth Messages
    |--------------------------------------------------------------------------
    */
    'auth' => [
        'login_success' => 'Signed in successfully.',
        'logout_success' => 'Signed out successfully.',
        'register_success' => 'Account created.',
        'password_updated' => 'Password updated successfully.',
        'password_reset_sent' => 'Password reset link has been sent.',
        'password_reset_success' => 'Password has been reset successfully.',
        'email_verified' => 'Email verified successfully.',
        'verification_sent' => 'Verification email has been sent.',
        'email_already_verified' => 'Email address already verified.',
        'invalid_verification_link' => 'Invalid verification link.',
        'expired_verification_link' => 'Invalid or expired verification link.',
        'invalid_credentials' => 'Invalid credentials.',
        'account_banned' => 'Your account has been banned.',
        'email_not_verified' => 'Please verify your email address.',
        'two_factor_required' => 'Two-factor authentication required.',
        'two_factor_invalid' => 'Invalid two-factor authentication code.',
        'account_deleted' => 'Your account has been deleted.',
        'password_incorrect' => 'The provided password is incorrect.',
        'email_change_forbidden_verified' => 'Email address cannot be changed after verification.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Pet Messages
    |--------------------------------------------------------------------------
    */
    'pets' => [
        'created' => 'Pet created successfully.',
        'updated' => 'Pet updated successfully.',
        'deleted' => 'Pet deleted successfully.',
        'not_found' => 'Pet not found.',
        'archived' => 'Pet archived successfully.',
        'unarchived' => 'Pet restored successfully.',
        'photo_uploaded' => 'Photo uploaded successfully.',
        'photo_deleted' => 'Photo deleted successfully.',
        'photo_not_found' => 'Photo not found.',
        'microchip_created' => 'Microchip record created successfully.',
        'microchip_updated' => 'Microchip record updated successfully.',
        'microchip_deleted' => 'Microchip record deleted successfully.',
        'photo_set_primary' => 'Primary photo set successfully.',
        'relationship_added' => 'Relationship added successfully.',
        'relationship_updated' => 'Relationship updated successfully.',
        'relationship_removed' => 'Relationship removed successfully.',
        'cannot_remove_owner' => 'Cannot remove owner relationship.',
        'already_has_relationship' => 'User already has this relationship with the pet.',
        'no_relationship' => 'You do not have an active relationship with this pet.',
        'last_owner_cannot_leave' => 'You are the last owner of this pet and cannot leave.',
        'left' => 'You have left this pet.',
        'user_removed' => 'User removed from this pet.',
        'cannot_assign_self' => 'You cannot assign yourself to this pet.',
        'cannot_downgrade_relationship' => 'This user already has equal or higher access on this pet.',
        'not_public' => 'This pet profile is not publicly available.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Medical Records Messages
    |--------------------------------------------------------------------------
    */
    'medical' => [
        'created' => 'Medical record created successfully.',
        'updated' => 'Medical record updated successfully.',
        'deleted' => 'Medical record deleted successfully.',
        'not_found' => 'Medical record not found.',
    ],
    'habits' => [
        'created' => 'Habit created successfully.',
        'updated' => 'Habit updated successfully.',
        'deleted' => 'Habit deleted successfully.',
        'archived' => 'Habit archived successfully.',
        'unarchived' => 'Habit restored successfully.',
        'entries_saved' => 'Habit entries saved successfully.',
        'must_own_all_selected_pets' => 'You must currently own all selected pets.',
        'integer_scale_requires_bounds' => 'Integer scale habits require minimum and maximum values.',
        'value_type_locked' => 'Habit tracking type cannot be changed after creation.',
        'yes_no_cannot_define_bounds' => 'Yes/no habits cannot define numeric bounds.',
        'reminder_time_required' => 'Reminder time is required when reminders are enabled.',
        'only_creator_can_change_pet_list' => 'Only the habit creator can change the pet list.',
        'pet_not_accessible' => 'That pet is not accessible in this habit.',
        'future_dates_not_allowed' => 'Habit activity cannot be tracked in the future.',
        'invalid_yes_no_value' => 'Yes/no habits only accept values 0 or 1.',
        'invalid_scale_value' => 'Value must be between :min and :max.',
        'default_name' => 'habit',
        'open_habit' => 'Open habit',
    ],

    /*
    |--------------------------------------------------------------------------
    | Helper Profile Messages
    |--------------------------------------------------------------------------
    */
    'helper' => [
        'created' => 'Helper profile created successfully.',
        'updated' => 'Helper profile updated successfully.',
        'deleted' => 'Helper profile deleted successfully.',
        'not_found' => 'Helper profile not found.',
        'archived' => 'Helper profile archived successfully.',
        'unarchived' => 'Helper profile restored successfully.',
        'cannot_archive_with_requests' => 'Cannot archive profile with associated placement requests.',
        'cannot_delete_with_requests' => 'Cannot delete profile with associated placement requests.',
        'only_archived_can_be_restored' => 'Only archived profiles can be restored.',
        'cities_not_found' => 'One or more cities not found.',
        'city_country_mismatch' => 'City :name does not belong to the specified country.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Storage Messages
    |--------------------------------------------------------------------------
    */
    'storage' => [
        'limit_exceeded' => 'Storage limit reached. Upgrade to Premium to unlock 5 GB storage.',
    ],

    'api' => [
        'daily_quota_exceeded' => 'Daily API quota reached (:limit requests/day). Quota resets at :reset.',
        'token_ability_forbidden' => 'This personal access token does not have the required :ability ability.',
        'token_management_session_only' => 'API token management is available only from a session-authenticated browser session.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Invitation Messages
    |--------------------------------------------------------------------------
    */
    'invitation' => [
        'created' => 'Invitation created successfully.',
        'sent' => 'Invitation sent successfully.',
        'accepted' => 'Invitation accepted successfully.',
        'declined' => 'Invitation declined successfully.',
        'cancelled' => 'Invitation cancelled successfully.',
        'not_found' => 'Invitation not found.',
        'expired' => 'This invitation has expired.',
        'already_used' => 'This invitation has already been used.',
        'invalid' => 'Invalid invitation.',
        'code_invalid_or_expired' => 'The provided invitation code is invalid or has expired.',
        'email_mismatch' => 'This invitation was sent to a different email address. Create an account with the address that received it.',
        'no_longer_valid' => 'This invitation is no longer valid.',
        'cannot_accept_own' => 'You cannot accept your own invitation.',
        'revoked' => 'Invitation revoked.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Notification Messages
    |--------------------------------------------------------------------------
    */
    'push_subscriptions' => [
        'endpoint_in_use' => 'This push subscription belongs to another user.',
    ],
    'notifications' => [
        'preferences_updated' => 'Notification preferences updated.',
        'marked_read' => 'Notification marked as read.',
        'all_marked_read' => 'All notifications marked as read.',
        'groups' => [
            'placement_owner' => 'Your placement requests',
            'placement_helper' => 'Your responses to placements',
            'pet_reminders' => 'Pet reminders',
            'account' => 'Account',
            'messaging' => 'Messaging',
            'activity' => 'Your activity',
            'other' => 'Other',
        ],
        'types' => [
            'placement_question_received' => [
                'label' => 'New public question',
                'description' => 'When someone asks a public question about a pet you are listing',
            ],
            'own_placement_response' => [
                'label' => 'You responded to a request',
                'description' => 'A record of offers you have made',
            ],
            'helper_profile_auto_created' => [
                'label' => 'Helper profile created for you',
                'description' => 'When we set up a basic profile so you can respond',
            ],
            'placement_request_response' => [
                'label' => 'New response to your request',
                'description' => 'When someone responds to your placement request',
            ],
            'helper_response_accepted' => [
                'label' => 'Your response was accepted',
                'description' => 'When a pet owner accepts your response',
            ],
            'helper_response_rejected' => [
                'label' => 'Your response was declined',
                'description' => 'When a pet owner declines your response',
            ],
            'helper_response_canceled' => [
                'label' => 'Helper withdrew their response',
                'description' => 'When a helper withdraws their response',
            ],
            'transfer_confirmed' => [
                'label' => 'Pet handover confirmed',
                'description' => 'When a helper confirms receiving a pet',
            ],
            'placement_ended' => [
                'label' => 'Placement has ended',
                'description' => 'When a placement you participated in has ended',
            ],
            'vaccination_reminder' => [
                'label' => 'Vaccination due soon',
                'description' => 'Reminders when vaccinations are due',
            ],
            'pet_birthday' => [
                'label' => 'Pet birthday',
                'description' => 'Notifications on your pet\'s birthday',
            ],
            'habit_reminder' => [
                'label' => 'Habit reminder',
                'description' => 'Reminders to log your habits',
            ],
            'email_verification' => [
                'label' => 'Email verification',
                'description' => 'Emails to verify your email address',
            ],
            'system_announcement' => [
                'label' => 'System announcements',
                'description' => 'Important updates and announcements from the platform',
            ],
            'new_message' => [
                'label' => 'New message',
                'description' => 'When you receive a new message',
            ],
            'chat_digest' => [
                'label' => 'Chat digest',
                'description' => 'Periodic summary of unread messages',
            ],
            'placement_request' => [
                'label' => 'Placement request',
            ],
            'transfer_accepted' => [
                'label' => 'Transfer accepted',
            ],
        ],
        'actions' => [
            'city_unapprove' => [
                'label' => 'Unapprove',
                'confirm_title' => 'Unapprove this city?',
                'confirm_description' => 'This will make the city unavailable to regular users until it is approved again.',
                'disabled_not_found' => 'City not found',
                'disabled_already' => 'Already unapproved',
                'success' => 'City unapproved',
                'already_unapproved' => 'City already unapproved',
            ],
        ],
    ],

    /*
    |--------------------------------------------------------------------------
    | Chat Messages
    |--------------------------------------------------------------------------
    */
    'chat' => [
        'created' => 'Chat created successfully.',
        'message_sent' => 'Message sent.',
        'not_found' => 'Chat not found.',
        'cannot_message_self' => 'You cannot message yourself.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Locale Messages
    |--------------------------------------------------------------------------
    */
    'locale' => [
        'updated' => 'Language preference updated.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Placement Request Messages
    |--------------------------------------------------------------------------
    */
    'placement' => [
        'not_found' => 'Placement request not found.',
        'not_active' => 'This placement request is no longer active.',
        'unauthorized_create' => 'You are not authorized to create a placement request for this pet.',
        'already_exists' => 'An active placement request of this type already exists for this pet.',
        'only_owner_can_finalize' => 'Only the pet owner can finalize this placement request.',
        'only_active_can_finalize' => 'Only active placement requests can be finalized.',
        'only_temporary_can_finalize' => 'Only temporary placements can be finalized this way.',
        'only_owner_can_cancel' => 'Only the pet owner can cancel this placement request.',
        'only_open_can_cancel' => 'Only open placement requests can be cancelled.',
        'only_owner_can_reopen' => 'Only the pet owner can re-open this placement request.',
        'only_closed_can_reopen' => 'Only cancelled or expired placement requests can be re-opened.',
        'cannot_respond' => 'You cannot respond to this placement request at this time.',
        'already_responded' => 'You have already responded to this placement request.',
        'cannot_self_respond' => 'You cannot respond to your own placement request.',
        'receipts' => [
            'responded' => 'You offered to help with :pet.',
            'profile_created' => 'We created a basic helper profile for you. You can add more about yourself any time.',
        ],
        'og' => [
            'permanent' => ':name needs a home',
            'foster' => ':name needs a foster home',
            'pet_sitting' => ':name needs someone to look after them',
            'fallback' => 'Meet them on Meo Mai Moi and offer to help.',
            'permanent_in_city' => ':name the :species needs a home in :city',
            'foster_in_city' => ':name the :species needs a foster home in :city',
            'pet_sitting_in_city' => ':name the :species needs a sitter in :city',
            'fallback_with_name' => 'Meet :name on Meo Mai Moi and offer to help.',
            'fallback_with_species' => ':name is a :species. Meet them on Meo Mai Moi and offer to help.',
            'fallback_with_city' => 'Meet :name in :city on Meo Mai Moi and offer to help.',
            'fallback_in_city' => ':name is a :species in :city. Meet them on Meo Mai Moi and offer to help.',
        ],
        'helper_profile_required' => 'You need a helper profile to respond to this placement request.',
        'invalid_helper_profile' => 'That helper profile is not yours.',
        'response_cannot_accept' => 'This response cannot be accepted in its current state.',
        'response_race_lost' => 'Someone else acted on this placement request first. Reload to see the current state.',
        'pet_has_no_owner' => 'This pet has no active owner, so the placement cannot be handed over.',
        'response_cannot_cancel' => 'This response cannot be cancelled in its current state.',
        'response_cannot_reject' => 'This response cannot be rejected in its current state.',
        'unauthorized_view_responses' => 'You are not authorized to view responses for this placement request.',
        'terms_not_found' => 'Placement terms not found.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Transfer Request Messages
    |--------------------------------------------------------------------------
    */
    'placement_questions' => [
        'submitted' => 'Thanks! Your question has been sent to the people caring for this pet. It becomes public once they answer it.',
        'answered' => 'Answer published.',
        'approved' => 'Question published.',
        'hidden' => 'Question hidden from public view.',
        'unhidden' => 'Question restored.',
        'anonymous_asker' => 'Removed at their request',
        'status' => [
            'pending' => 'Waiting for an answer',
            'published' => 'Public',
            'hidden' => 'Hidden',
        ],
        'errors' => [
            'listing_not_open' => 'This listing is not accepting questions right now.',
            'already_published' => 'This question is already public.',
            'nothing_to_publish' => 'Write an answer, or approve the question to publish it as it is.',
            'invalid_confirmation_token' => 'This confirmation link is no longer valid. Your question was still delivered.',
            'too_many_pending_questions' => 'This listing has a lot of unanswered questions already. Please try again later.',
            'not_public' => 'This question is not public.',
        ],
        'notifications' => [
            'received' => ':name asked a public question about :pet',
            'digest' => '{1} :count question about :pet is waiting for an answer|[2,*] :count questions about :pet are waiting for an answer',
        ],
    ],

    'transfer' => [
        'only_pending_reject' => 'Only pending requests can be rejected.',
        'only_pending_cancel' => 'Only pending requests can be canceled.',
        'only_pending_confirm' => 'Only pending transfers can be confirmed.',
    ],

    /*
    |--------------------------------------------------------------------------
    | City Messages
    |--------------------------------------------------------------------------
    */
    'city' => [
        'not_found' => 'City not found.',
        'country_mismatch' => 'Selected city does not belong to the specified country.',
        'limit_reached' => 'You have reached the limit of 10 cities per 24 hours. Please try again later.',
        'already_exists' => 'A city with this name already exists for this country.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Category Messages
    |--------------------------------------------------------------------------
    */
    'category' => [
        'already_exists' => 'A category with this name already exists for this pet type.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Message/Messaging Messages
    |--------------------------------------------------------------------------
    */
    'message' => [
        'listing_not_open' => 'This listing is closed, so you cannot start a conversation about it.',
        'verify_email_to_enquire' => 'Please verify your email address before contacting a listing.',
        'too_many_enquiries' => 'You have started a lot of new conversations recently. Please try again later.',
        'unauthorized_view' => 'You are not authorized to view this message.',
        'unauthorized_mark_read' => 'You are not authorized to mark this message as read.',
        'unauthorized_delete' => 'You are not authorized to delete this message.',
        'group_not_implemented' => 'Group chats are not yet implemented.',
        'only_owner_can_message' => 'Only the placement request owner can message helpers in this request.',
        'group_chat_not_available_to_tokens' => 'API tokens cannot open or post into a group placement chat.',
        'recipient_must_be_helper' => 'Recipient must be a helper who responded to the placement request.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Email Messages
    |--------------------------------------------------------------------------
    */
    'emails' => [
        'app_description' => 'Meo Mai Moi is a comprehensive pet care management platform',
        'subjects' => [
            'placement_question_confirmation' => 'Confirm your email to hear back about :pet',
            'placement_question_answered' => 'Your question about :pet has been answered',
            'placement_request_response' => 'New response to your placement request for :pet',
            'placement_request_response_without_pet' => 'New response to your placement request for your pet',
            'helper_response_accepted' => 'Great news! Your response for :pet has been accepted',
            'helper_response_accepted_without_pet' => 'Great news! Your response to help with a pet has been accepted',
            'placement_ended' => 'Your placement for :pet has ended',
            'placement_ended_without_pet' => 'Your pet placement has ended',
            'new_message' => 'New message from :sender',
            'chat_digest' => 'You have :count new message(s)',
            'vaccination_reminder' => 'Reminder: :pet is due for :vaccine :due',
            'vaccination_reminder_without_pet' => 'Reminder: your pet is due for :vaccine :due',
            'pet_birthday' => '🎂 Happy birthday, :pet!',
            'pet_birthday_without_pet' => '🎂 Happy birthday to your pet!',
            'pet_birthday_with_age' => '🎂 Happy birthday, :pet! :age today',
            'pet_birthday_without_pet_with_age' => '🎂 Happy birthday to your pet! :age today',
            'habit_reminder' => 'Reminder: log :habit today',
            'helper_response_canceled' => 'A helper withdrew their response for :pet',
            'helper_response_canceled_without_pet' => 'A helper withdrew their response to your placement request',
            'helper_response_rejected' => 'Update on your response for :pet',
            'helper_response_rejected_without_pet' => 'Update on your response to help with a pet',
            'transfer_confirmed' => 'Handover confirmed for :pet',
            'transfer_confirmed_without_pet' => 'Handover of your pet confirmed',
            'email_verification' => 'Verify your email address - :app',
            'password_reset' => 'Reset your password - :app',
            'invitation' => "You're invited! - :app",
        ],
        'placement_question_confirmation' => [
            'title' => 'One last step',
            'intro' => 'You asked a question about :pet.',
            'explain' => 'Your question has already been sent. Confirm your address if you would like an email when it is answered - we will only write to you once.',
            'button' => 'Yes, email me the answer',
            'ignore' => 'If you would rather not hear back, ignore this email. We will delete your address.',
            'public_warning' => 'Remember that your question and its answer will be shown publicly, along with the name you gave. Your email address is never shown.',
        ],
        'placement_question_answered' => [
            'title' => 'You have an answer',
            'intro' => 'Someone caring for :pet has answered your question.',
            'your_question' => 'You asked:',
            'the_answer' => 'The answer:',
            'button' => 'See it on the listing',
            'one_off' => 'This is the only email we will send about this question.',
        ],

        'common' => [
            'hello' => 'Hello, :name,',
            'hello_heading' => 'Hello, :name',
            'hello_simple' => 'Hello there!',
            'hi' => 'Hi :name,',
            'thanks' => 'Thanks,',
            'team' => 'The :app Team',
            'best_regards' => 'Best regards,',
            'view_response' => 'View response',
            'view_message' => 'View message',
            'view_messages' => 'View messages',
            'view_request' => 'View request details',
            'view_pet' => 'Open pet profile',
            'browse_requests' => 'Browse other requests',
            'verify_email' => 'Verify email',
            'reset_password' => 'Reset my password',
            'accept_invitation' => 'Accept invitation',
            'unsubscribe' => 'Unsubscribe',
            'sent_from' => 'This email was sent from :app',
            'notification_preferences_footer_before' => 'You can manage your notifications in your',
            'notification_preferences_settings' => 'Settings',
            'notification_preferences_footer_middle' => 'page, or immediately',
            'notification_preferences_footer_after' => 'from all email notifications here.',
            'button_trouble' => "If you're having trouble clicking the \":action\" button, copy and paste the URL below into your web browser:",
            'footer_text' => 'Remember to respond promptly to maintain good communication with potential helpers.',
            'your_pet' => 'your pet',
            'a_pet' => 'a pet',
            'the_pet' => 'the pet',
            'someone' => 'Someone',
            'a_vaccine' => 'a vaccine',
            'soon' => 'soon',
            'type' => 'Type:',
            'location' => 'Location:',
            'age' => 'Age:',
            'years_old' => ':count year old|:count years old',
            'status' => 'Status:',
        ],
        'verification' => [
            'title' => 'Verify your email address',
            'welcome' => 'Welcome to :app!',
            'thanks_registering' => 'Thank you for creating an account with :app! To finish creating your account and start managing your pet\'s care, please verify your email address by clicking the button below.',
            'expire' => 'This verification link will expire in :minutes minutes for security reasons.',
            'ignore' => 'If you didn\'t create an account with :app, you can safely ignore this email.',
        ],
        'password_reset' => [
            'title' => 'Password reset request',
            'intro' => 'We received a request to reset your password for your :app account.',
            'account' => 'Account:',
            'requested_at' => 'Requested at:',
            'click_button' => 'Click the button below to reset your password:',
            'notice_title' => 'Security notice:',
            'notice_expire' => 'This link will expire in :minutes minutes',
            'notice_ignore' => 'If you didn\'t request this reset, you can safely ignore this email',
            'notice_safety' => 'Your password won\'t be changed unless you click the link above',
            'support' => 'If you\'re having trouble accessing your account or didn\'t request this password reset, please contact our support team.',
            'sent_from' => 'This email was sent from :app',
            'unsubscribe_notice' => 'If you no longer wish to receive these emails, please update your account preferences or contact support.',
        ],
        'invitation' => [
            'title' => '🎉 You\'re invited!',
            'intro' => ':inviter has invited you to join :app.',
            'community' => 'We\'re building an amazing community and would love to have you as part of it!',
            'notes_title' => 'Important notes:',
            'note_personal' => 'This invitation is personal to you and cannot be shared',
            'note_expire' => 'The invitation link will expire if not used',
            'note_questions' => 'If you have any questions, just reply to this email',
            'closing' => 'We can\'t wait to welcome you to the community!',
        ],
        'helper_response_accepted' => [
            'greeting' => 'Wonderful news, :name!',
            'intro' => 'Your response to help with a pet has been accepted! The pet owner has chosen you to provide care.',
            'about_pet' => 'About :name:',
            'request_details' => '✓ Request details:',
            'start_date' => 'Start date:',
            'end_date' => 'End date:',
            'special_notes' => 'Special notes:',
            'next_steps' => 'The pet owner will be in touch with you soon to coordinate the handover details. Please be prepared to:',
            'checklist_title' => 'Preparation checklist:',
            'checklist_space' => 'Prepare a safe and comfortable space for :pet',
            'checklist_space_without_pet' => 'Prepare a safe and comfortable space for the pet',
            'checklist_supplies' => 'Stock up on necessary supplies (food, litter, toys)',
            'checklist_medical' => 'Review any medical or care instructions from the owner',
            'checklist_logistics' => 'Coordinate pickup/delivery logistics',
            'checklist_contact' => 'Exchange contact information for ongoing communication',
            'closing' => 'Thank you for opening your heart and home to help :pet in need. Your kindness makes a real difference!',
            'closing_without_pet' => 'Thank you for opening your heart and home to help a pet in need. Your kindness makes a real difference!',
        ],
        'helper_response_canceled' => [
            'intro' => 'A helper has withdrawn their response to your placement request.',
            'status_active' => 'Status: Your placement request is still active',
            'reason' => ':helper has decided to withdraw their response. This could be due to personal circumstances or scheduling conflicts.',
            'next_steps_title' => 'What\'s next?',
            'next_steps_intro' => 'Your placement request remains open and other helpers can still respond. You can:',
            'next_step_review' => 'Review other existing responses',
            'next_step_wait' => 'Wait for new responses from other helpers',
            'next_step_update' => 'Update your placement request details if needed',
            'view_request' => 'View your placement request',
        ],
        'helper_response_rejected' => [
            'intro' => 'Thank you for your interest in helping with a pet placement request. While your response wasn\'t selected this time, we truly appreciate your willingness to help.',
            'explanation' => 'Your response to help with :pet was declined.',
            'explanation_without_pet' => 'Your response to help with a pet was declined.',
            'encouragement_title' => 'Don\'t be discouraged!',
            'encouragement_text' => 'Your willingness to help is valuable, and there are many pets who need caring people like you. We encourage you to:',
            'encouragement_browse' => 'Continue browsing available placement requests',
            'encouragement_profile' => 'Keep your helper profile updated and active',
            'encouragement_types' => 'Consider different types of help (fostering, adoption, temporary care)',
            'mission' => 'Every pet deserves a loving home, and your contribution to our community helps make that possible. Thank you for being part of our mission to help animals in need.',
            'stay_connected' => 'Stay Connected: Keep an eye on new placement requests that match your preferences. The perfect match might be just around the corner!',
        ],
        'new_message' => [
            'intro' => 'You have received a new message from :sender.',
        ],
        'chat_digest' => [
            'intro' => 'You have :count unread message(s) waiting for you.',
            'message_count' => '{1} :count message|[2,*] :count messages',
        ],
        'pet_birthday' => [
            'title' => '🎂 Happy birthday!',
            'intro' => 'Today is a special day! :pet is celebrating their birthday (:age)!',
            'intro_without_pet' => 'Today is a special day! Your pet is celebrating their birthday (:age)!',
            'intro_no_age' => 'Today is a special day! :pet is celebrating their birthday!',
            'intro_no_age_without_pet' => 'Today is a special day! Your pet is celebrating their birthday!',
            'celebrate' => 'Don\'t forget to celebrate with them! 🎉',
            'view_profile' => 'You can view :pet\'s profile here:',
            'unsubscribe_notice' => 'If you no longer wish to receive these reminders, you can manage your preferences here:',
        ],
        'placement_ended' => [
            'intro' => 'The placement has come to an end.',
            'status_returned' => 'Status: Returned to owner',
            'explanation' => 'The owner has marked :pet as returned, and the placement is now complete. Thank you for your dedication and care during this time!',
            'explanation_without_pet' => 'The owner has confirmed the pet\'s return, and the placement is now complete. Thank you for your care!',
            'thanks_helping' => 'Thank you for helping!',
            'contribution' => 'Your contribution made a real difference. Pet owners like you help make our community stronger.',
            'next_steps_intro' => 'Consider helping with future placement requests',
            'next_step_profile' => 'Keep your helper profile updated',
            'next_step_share' => 'Share your experience with others',
            'closing' => 'Thank you for being part of our pet care community!',
        ],
        'placement_request_response' => [
            'intro' => 'Great news! You\'ve received a new response to your placement request for :pet.',
            'helper_intro' => ':helper has responded to your placement request.',
            'helper_interest' => 'They are interested in helping with :pet.',
            'helper_details_title' => 'Helper details:',
            'helper_available' => 'Available for:',
            'helper_foster_adopt' => 'Fostering and adoption',
            'helper_foster' => 'Fostering',
            'helper_adopt' => 'Adoption',
            'helper_experience' => 'Experience:',
            'fallback_intro' => 'Someone has responded to your placement request and is interested in helping with your pet.',
            'closing' => 'You can review their profile and respond to their interest by visiting your requests page.',
        ],
        'transfer_confirmed' => [
            'intro' => 'Great news! The physical handover has been confirmed.',
            'placement_type' => 'Placement type:',
            'confirmation' => ':helper has confirmed that they have received :pet.',
            'confirmation_without_pet' => ':helper has confirmed that they have received your pet.',
            'complete_title' => 'Handover complete!',
            'active_intro' => 'The placement is now active. You can communicate with the helper through the app\'s messaging system if you need to share any information about :pet\'s care routine.',
            'active_intro_without_pet' => 'The placement is now active. You can message the helper in the app to discuss your pet\'s care.',
            'closing' => 'Thank you for using our platform to find the best care for your pet.',
        ],
        'vaccination_reminder' => [
            'title' => 'Vaccination reminder',
            'intro' => 'This is a friendly reminder that :pet is due for :vaccine on :date.',
            'intro_without_pet' => 'This is a reminder that your pet is due for :vaccine on :date.',
            'due_soon' => 'This is a friendly reminder that :pet is due for :vaccine soon.',
            'due_soon_without_pet' => 'This is a reminder that your pet is due for :vaccine soon.',
            'notes' => 'Notes:',
            'view_health' => 'You can view :pet\'s health records here:',
            'view_health_without_pet' => 'You can view your pet\'s health records here:',
            'unsubscribe_notice' => 'If you no longer wish to receive these reminders, you can manage your preferences here:',
        ],
        'habit_reminder' => [
            'title' => 'Habit reminder',
            'intro' => 'This is a reminder to log :habit for :date.',
        ],
    ],

    /*
    |--------------------------------------------------------------------------
    | Email Service Messages
    |--------------------------------------------------------------------------
    */
    'email' => [
        'verification_unavailable' => 'We are unable to send a verification email at the moment. Please try again later.',
        'send_failed' => 'We are unable to send email at the moment. Please try again later.',
    ],

    'error_events' => [
        'store_failed' => 'The error report could not be stored.',
        'context_size' => 'The context may not exceed 16 KB.',
        'context_string_size' => 'Each string in the context may not exceed 2000 characters.',
    ],

    /*
    |--------------------------------------------------------------------------
    | User Profile Messages
    |--------------------------------------------------------------------------
    */
    'profile' => [
        'no_avatar' => 'No avatar to delete.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Admin Messages
    |--------------------------------------------------------------------------
    */
    'admin' => [
        'cannot_ban_admin' => 'Cannot ban an admin user.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Impersonation Messages
    |--------------------------------------------------------------------------
    */
    'impersonation' => [
        'not_impersonating' => 'Not impersonating.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Unsubscribe Messages
    |--------------------------------------------------------------------------
    */
    'unsubscribe' => [
        'invalid_request' => 'Invalid unsubscribe request. The link may be expired or invalid.',
        'all_email_success' => 'You have successfully unsubscribed from all email notifications.',
        'type_success' => 'You have been successfully unsubscribed from this notification type.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Telegram Bot Messages
    |--------------------------------------------------------------------------
    */
    'telegram' => [
        'welcome_created' => "Hey! Pleased to see you on :app_name! 🐈\n\nYour account is ready. There are two ways to use the app — come back to your browser, or stay right here in Telegram.",
        'welcome_back' => "Welcome back, :name! 👋\n\nYou're already registered. Open the app in your browser, or stay here in Telegram.",
        'open_telegram_button' => 'Stay in Telegram',
        'open_browser_button' => 'Open in browser',
        'invalid_login_handshake' => 'This browser sign-in request has expired. Please start again from the sign-in page.',
        'linked' => "Telegram account linked! 🎉\n\nYou'll get notifications from :app_name here. There are two ways to use the app — open it in your browser, or stay right here in Telegram.",
        'invite_only' => 'Account creation is currently invite-only. If you already have an account, you can link it from Settings → Account in the app.',
        'identify_error' => 'Unable to identify your Telegram account. Please try again.',
        'invalid_token' => "This link has expired or is invalid. Please go to Settings → Account and click \"Connect Telegram\" again to get a new link.\n\n<a href=\":url/settings/account\">Open Account Settings</a>",
    ],
    'seo' => [
        'questions' => 'Questions and answers',
        'awaiting_answer' => 'Awaiting an answer',
        'default_description' => 'A free platform for pet rescue, rehoming and everyday care.',
        'landing' => [
            'title' => 'Meo Mai Moi: rescue, rehoming and everyday pet care',
            'description' => 'Find a home for a rescued pet, offer to foster or sit, and keep health records in one place. Free, with no limits.',
        ],
        'placements' => [
            'title' => 'Pets looking for a home',
            'description' => 'Open listings from owners and rescues: permanent homes, foster placements and pet sitting.',
        ],
        'city' => [
            'title' => 'Pets looking for a home in :city',
            'title_with_species' => 'Pets looking for a home in :city (:species)',
            'title_by_type' => [
                'cat' => 'Cats looking for a home in :city',
                'dog' => 'Dogs looking for a home in :city',
            ],
            'description' => 'Open listings in :city from owners and rescues: permanent homes, foster placements and pet sitting.',
        ],
        'helpers' => [
            'title' => 'People offering to help',
            'description' => 'Fosters, sitters and volunteers near you who have offered to take a pet in.',
        ],
        'helper_profile' => [
            'title' => 'Someone in :location offering to help',
            'title_without_location' => 'Someone offering to help with a pet',
            'description' => 'A helper profile on Meo Mai Moi. Get in touch about fostering, sitting or adoption.',
        ],
        'pet' => [
            'photo_alt' => 'Photo of :name',
            'title' => ':name on Meo Mai Moi',
            'title_with_location' => ':name in :location',
            'description' => 'Meet :name on Meo Mai Moi and offer to help.',
        ],
    ],
];
