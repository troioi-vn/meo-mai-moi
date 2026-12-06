<?php

declare(strict_types=1);

return [
    'sharing' => ['user_not_suggested' => 'Người này không còn có trong danh sách gợi ý.'],
    'enums' => [
        'placement_request_type' => [
            'foster_paid' => 'Nhận nuôi tạm thời (có phí)',
            'foster_free' => 'Nhận nuôi tạm thời (miễn phí)',
            'permanent' => 'Nhận nuôi lâu dài',
            'pet_sitting' => 'Trông giữ thú cưng',
        ],
        'placement_request_status' => [
            'open' => 'Mở',
            'fulfilled' => 'Đã hoàn thành',
            'pending_transfer' => 'Đang chờ chuyển giao',
            'active' => 'Đang hoạt động',
            'finalized' => 'Đã kết thúc',
            'expired' => 'Hết hạn',
            'cancelled' => 'Đã hủy',
        ],
    ],

    /*
    |--------------------------------------------------------------------------
    | General Messages
    |--------------------------------------------------------------------------
    */
    'success' => 'Thao tác hoàn tất thành công.',
    'error' => 'Đã xảy ra lỗi.',
    'not_found' => 'Không tìm thấy tài nguyên.',
    'unauthorized' => 'Bạn không có quyền thực hiện hành động này.',
    'forbidden' => 'Truy cập bị từ chối.',
    'unauthenticated' => 'Chưa xác thực.',
    'idempotency' => [
        'unauthenticated' => 'Khóa idempotency yêu cầu người dùng đã xác thực.',
        'conflict' => 'Khóa idempotency này đã được dùng cho một yêu cầu khác.',
        'in_progress' => 'Một yêu cầu với khóa idempotency này vẫn đang được xử lý. Hãy thử lại sau.',
    ],
    'offline' => [
        'version_conflict' => 'Bản ghi này đã thay đổi trên máy chủ kể từ khi bạn chỉnh sửa ngoại tuyến. Hãy xem xét xung đột trước khi đồng bộ lại.',
    ],
    'image_preview' => '📷 Hình ảnh',

    /*
    |--------------------------------------------------------------------------
    | Auth Messages
    |--------------------------------------------------------------------------
    */
    'auth' => [
        'login_success' => 'Đăng nhập thành công.',
        'logout_success' => 'Đăng xuất thành công.',
        'register_success' => 'Đăng ký thành công.',
        'password_updated' => 'Mật khẩu đã được cập nhật thành công.',
        'password_reset_sent' => 'Liên kết khôi phục mật khẩu đã được gửi.',
        'password_reset_success' => 'Khôi phục mật khẩu thành công.',
        'email_verified' => 'Xác minh email thành công.',
        'verification_sent' => 'Email xác minh đã được gửi.',
        'email_already_verified' => 'Địa chỉ email đã được xác minh.',
        'invalid_verification_link' => 'Liên kết xác minh không hợp lệ.',
        'expired_verification_link' => 'Liên kết xác minh không hợp lệ hoặc đã hết hạn.',
        'invalid_credentials' => 'Thông tin đăng nhập không chính xác.',
        'account_banned' => 'Tài khoản của bạn đã bị khóa.',
        'email_not_verified' => 'Vui lòng xác minh địa chỉ email của bạn.',
        'two_factor_required' => 'Yêu cầu xác thực hai yếu tố.',
        'two_factor_invalid' => 'Mã xác thực hai yếu tố không hợp lệ.',
        'account_deleted' => 'Tài khoản của bạn đã bị xóa.',
        'password_incorrect' => 'Mật khẩu không chính xác.',
        'email_change_forbidden_verified' => 'Không thể thay đổi địa chỉ email sau khi xác minh.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Pet Messages
    |--------------------------------------------------------------------------
    */
    'pets' => [
        'created' => 'Thêm thú cưng thành công.',
        'updated' => 'Cập nhật thông tin thú cưng thành công.',
        'deleted' => 'Xóa thú cưng thành công.',
        'not_found' => 'Không tìm thấy thú cưng.',
        'archived' => 'Lưu trữ thú cưng thành công.',
        'unarchived' => 'Bỏ lưu trữ thú cưng thành công.',
        'photo_uploaded' => 'Tải ảnh lên thành công.',
        'photo_deleted' => 'Xóa ảnh thành công.',
        'photo_not_found' => 'Không tìm thấy ảnh.',
        'microchip_created' => 'Tạo hồ sơ chip thành công.',
        'microchip_updated' => 'Cập nhật hồ sơ chip thành công.',
        'microchip_deleted' => 'Xóa hồ sơ chip thành công.',
        'photo_set_primary' => 'Thiết lập ảnh chính thành công.',
        'relationship_added' => 'Thêm mối quan hệ thành công.',
        'relationship_updated' => 'Cập nhật mối quan hệ thành công.',
        'relationship_removed' => 'Xóa mối quan hệ thành công.',
        'cannot_remove_owner' => 'Không thể xóa mối quan hệ chủ sở hữu.',
        'already_has_relationship' => 'Người dùng đã có mối quan hệ này với thú cưng.',
        'no_relationship' => 'Bạn không có mối liên hệ đang hoạt động với thú cưng này.',
        'last_owner_cannot_leave' => 'Bạn là chủ sở hữu cuối cùng của thú cưng này và không thể rời đi.',
        'left' => 'Bạn đã rời khỏi hồ sơ thú cưng này.',
        'user_removed' => 'Đã xóa người dùng khỏi hồ sơ thú cưng này.',
        'cannot_assign_self' => 'Bạn không thể tự gán mình cho thú cưng này.',
        'cannot_downgrade_relationship' => 'Người dùng này đã có quyền truy cập bằng hoặc cao hơn trên thú cưng này.',
        'not_public' => 'Hồ sơ thú cưng này không được công khai.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Medical Records Messages
    |--------------------------------------------------------------------------
    */
    'medical' => [
        'created' => 'Tạo hồ sơ y tế thành công.',
        'updated' => 'Cập nhật hồ sơ y tế thành công.',
        'deleted' => 'Xóa hồ sơ y tế thành công.',
        'not_found' => 'Không tìm thấy hồ sơ y tế.',
    ],
    'habits' => [
        'created' => 'Tạo thói quen thành công.',
        'updated' => 'Cập nhật thói quen thành công.',
        'deleted' => 'Xóa thói quen thành công.',
        'archived' => 'Lưu trữ thói quen thành công.',
        'unarchived' => 'Khôi phục thói quen thành công.',
        'entries_saved' => 'Đã lưu bản ghi thói quen.',
        'must_own_all_selected_pets' => 'Bạn phải là chủ hiện tại của tất cả thú cưng đã chọn.',
        'integer_scale_requires_bounds' => 'Thói quen dạng số cần giá trị nhỏ nhất và lớn nhất.',
        'value_type_locked' => 'Không thể thay đổi kiểu theo dõi của thói quen sau khi đã tạo.',
        'yes_no_cannot_define_bounds' => 'Thói quen có/không không thể dùng giới hạn số.',
        'reminder_time_required' => 'Cần có giờ nhắc khi bật nhắc nhở.',
        'only_creator_can_change_pet_list' => 'Chỉ người tạo thói quen mới có thể thay đổi danh sách thú cưng.',
        'pet_not_accessible' => 'Thú cưng đó không khả dụng trong thói quen này.',
        'future_dates_not_allowed' => 'Không thể ghi lại hoạt động thói quen trong tương lai.',
        'invalid_yes_no_value' => 'Thói quen có/không chỉ chấp nhận giá trị 0 hoặc 1.',
        'invalid_scale_value' => 'Giá trị phải nằm trong khoảng :min đến :max.',
        'default_name' => 'thói quen',
        'open_habit' => 'Mở thói quen',
    ],

    /*
    |--------------------------------------------------------------------------
    | Helper Profile Messages
    |--------------------------------------------------------------------------
    */
    'helper' => [
        'created' => 'Tạo hồ sơ người hỗ trợ thành công.',
        'updated' => 'Cập nhật hồ sơ người hỗ trợ thành công.',
        'deleted' => 'Xóa hồ sơ người hỗ trợ thành công.',
        'not_found' => 'Không tìm thấy hồ sơ người hỗ trợ.',
        'archived' => 'Lưu trữ hồ sơ người hỗ trợ thành công.',
        'unarchived' => 'Bỏ lưu trữ hồ sơ người hỗ trợ thành công.',
        'cannot_archive_with_requests' => 'Không thể lưu trữ hồ sơ khi có các yêu cầu gửi gắm liên quan.',
        'cannot_delete_with_requests' => 'Không thể xóa hồ sơ khi có các yêu cầu gửi gắm liên quan.',
        'only_archived_can_be_restored' => 'Chỉ có hồ sơ đã lưu trữ mới có thể được khôi phục.',
        'cities_not_found' => 'Một hoặc nhiều thành phố không tồn tại.',
        'city_country_mismatch' => 'Thành phố :name không thuộc quốc gia đã chọn.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Thông báo dung lượng
    |--------------------------------------------------------------------------
    */
    'storage' => [
        'limit_exceeded' => 'Đã đạt giới hạn dung lượng. Nâng cấp Premium để mở khóa 5 GB.',
    ],

    'api' => [
        'daily_quota_exceeded' => 'Đã đạt hạn mức API hàng ngày (:limit yêu cầu/ngày). Hạn mức sẽ đặt lại lúc :reset.',
        'token_ability_forbidden' => 'Token truy cập cá nhân này không có quyền :ability cần thiết.',
        'token_management_session_only' => 'Quản lý API token chỉ khả dụng từ phiên trình duyệt đã xác thực.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Invitation Messages
    |--------------------------------------------------------------------------
    */
    'invitation' => [
        'created' => 'Tạo lời mời thành công.',
        'sent' => 'Gửi lời mời thành công.',
        'accepted' => 'Chấp nhận lời mời thành công.',
        'declined' => 'Từ chối lời mời thành công.',
        'cancelled' => 'Hủy lời mời thành công.',
        'not_found' => 'Không tìm thấy lời mời.',
        'expired' => 'Lời mời này đã hết hạn.',
        'already_used' => 'Lời mời này đã được sử dụng.',
        'invalid' => 'Lời mời không hợp lệ.',
        'code_invalid_or_expired' => 'Mã mời không hợp lệ hoặc đã hết hạn.',
        'email_mismatch' => 'Lời mời này được gửi tới một địa chỉ email khác. Hãy đăng ký bằng địa chỉ đã nhận lời mời.',
        'no_longer_valid' => 'Lời mời này không còn hiệu lực.',
        'cannot_accept_own' => 'Bạn không thể chấp nhận lời mời của chính mình.',
        'revoked' => 'Đã thu hồi lời mời.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Notification Messages
    |--------------------------------------------------------------------------
    */
    'push_subscriptions' => [
        'endpoint_in_use' => 'Đăng ký push này thuộc về người dùng khác.',
    ],
    'notifications' => [
        'preferences_updated' => 'Cập nhật tùy chọn thông báo thành công.',
        'marked_read' => 'Đã đánh dấu thông báo là đã đọc.',
        'all_marked_read' => 'Đã đánh dấu tất cả thông báo là đã đọc.',
        'groups' => [
            'placement_owner' => 'Yêu cầu gửi gắm của bạn',
            'placement_helper' => 'Phản hồi gửi gắm của bạn',
            'pet_reminders' => 'Nhắc nhở thú cưng',
            'account' => 'Tài khoản',
            'messaging' => 'Tin nhắn',
            'activity' => 'Hoạt động của bạn',
            'other' => 'Khác',
        ],
        'types' => [
            'placement_question_received' => [
                'label' => 'Câu hỏi công khai mới',
                'description' => 'Khi có người đặt câu hỏi công khai về thú cưng trong tin đăng của bạn',
            ],
            'own_placement_response' => [
                'label' => 'Bạn đã phản hồi một yêu cầu',
                'description' => 'Ghi nhận các đề nghị bạn đã gửi',
            ],
            'helper_profile_auto_created' => [
                'label' => 'Đã tạo hồ sơ người hỗ trợ cho bạn',
                'description' => 'Khi chúng tôi tạo hồ sơ cơ bản để bạn có thể phản hồi',
            ],
            'placement_request_response' => [
                'label' => 'Phản hồi mới cho yêu cầu của bạn',
                'description' => 'Khi có người phản hồi yêu cầu gửi gắm của bạn',
            ],
            'helper_response_accepted' => [
                'label' => 'Phản hồi của bạn đã được chấp nhận',
                'description' => 'Khi chủ thú cưng chấp nhận phản hồi của bạn',
            ],
            'helper_response_rejected' => [
                'label' => 'Phản hồi của bạn đã bị từ chối',
                'description' => 'Khi chủ thú cưng từ chối phản hồi của bạn',
            ],
            'helper_response_canceled' => [
                'label' => 'Người hỗ trợ đã rút phản hồi',
                'description' => 'Khi người hỗ trợ rút lại phản hồi của họ',
            ],
            'transfer_confirmed' => [
                'label' => 'Đã xác nhận chuyển giao thú cưng',
                'description' => 'Khi người hỗ trợ xác nhận đã nhận thú cưng',
            ],
            'placement_ended' => [
                'label' => 'Giai đoạn gửi gắm đã kết thúc',
                'description' => 'Khi giai đoạn gửi gắm bạn tham gia đã kết thúc',
            ],
            'vaccination_reminder' => [
                'label' => 'Nhắc nhở tiêm chủng',
                'description' => 'Nhắc nhở khi đến hạn tiêm chủng',
            ],
            'pet_birthday' => [
                'label' => 'Sinh nhật thú cưng',
                'description' => 'Thông báo vào ngày sinh nhật của thú cưng',
            ],
            'habit_reminder' => [
                'label' => 'Nhắc nhở thói quen',
                'description' => 'Nhắc bạn ghi lại thói quen',
            ],
            'email_verification' => [
                'label' => 'Xác minh email',
                'description' => 'Email xác minh địa chỉ email của bạn',
            ],
            'system_announcement' => [
                'label' => 'Thông báo hệ thống',
                'description' => 'Các cập nhật và thông báo quan trọng từ nền tảng',
            ],
            'new_message' => [
                'label' => 'Tin nhắn mới',
                'description' => 'Khi bạn nhận được tin nhắn mới',
            ],
            'chat_digest' => [
                'label' => 'Tóm tắt tin nhắn',
                'description' => 'Tóm tắt định kỳ các tin nhắn chưa đọc',
            ],
            'placement_request' => [
                'label' => 'Yêu cầu gửi gắm',
            ],
            'transfer_accepted' => [
                'label' => 'Đã chấp nhận bàn giao',
            ],
        ],
        'actions' => [
            'city_unapprove' => [
                'label' => 'Bỏ phê duyệt',
                'confirm_title' => 'Bỏ phê duyệt thành phố này?',
                'confirm_description' => 'Điều này sẽ làm cho thành phố không hiển thị với người dùng cho đến khi được phê duyệt lại.',
                'disabled_not_found' => 'Không tìm thấy thành phố',
                'disabled_already' => 'Đã bỏ phê duyệt',
                'success' => 'Đã bỏ phê duyệt thành phố',
                'already_unapproved' => 'Thành phố đã được bỏ phê duyệt rồi',
            ],
        ],
    ],

    /*
    |--------------------------------------------------------------------------
    | Chat Messages
    |--------------------------------------------------------------------------
    */
    'chat' => [
        'created' => 'Tạo cuộc trò chuyện thành công.',
        'message_sent' => 'Đã gửi tin nhắn.',
        'not_found' => 'Không tìm thấy cuộc trò chuyện.',
        'cannot_message_self' => 'Bạn không thể gửi tin nhắn cho chính mình.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Locale Messages
    |--------------------------------------------------------------------------
    */
    'locale' => [
        'updated' => 'Đã cập nhật tùy chọn ngôn ngữ.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Placement Request Messages
    |--------------------------------------------------------------------------
    */
    'placement' => [
        'not_found' => 'Không tìm thấy yêu cầu gửi gắm.',
        'not_active' => 'Yêu cầu gửi gắm này không còn hoạt động.',
        'unauthorized_create' => 'Bạn không có quyền tạo yêu cầu gửi gắm cho thú cưng này.',
        'already_exists' => 'Đã tồn tại một yêu cầu gửi gắm cùng loại đang hoạt động cho thú cưng này.',
        'only_owner_can_finalize' => 'Chỉ chủ sở hữu thú cưng mới có thể hoàn tất yêu cầu gửi gắm này.',
        'only_active_can_finalize' => 'Chỉ có thể hoàn tất các yêu cầu gửi gắm đang hoạt động.',
        'only_temporary_can_finalize' => 'Chỉ có thể hoàn tất gửi gắm tạm thời theo cách này.',
        'only_owner_can_cancel' => 'Chỉ chủ sở hữu thú cưng mới có thể hủy yêu cầu gửi gắm này.',
        'only_open_can_cancel' => 'Chỉ có thể hủy các yêu cầu gửi gắm đang mở.',
        'only_owner_can_reopen' => 'Chỉ chủ sở hữu thú cưng mới có thể mở lại yêu cầu gửi gắm này.',
        'only_closed_can_reopen' => 'Chỉ có thể mở lại các yêu cầu gửi gắm đã hủy hoặc hết hạn.',
        'cannot_respond' => 'Bạn không thể phản hồi yêu cầu gửi gắm này vào lúc này.',
        'already_responded' => 'Bạn đã phản hồi yêu cầu gửi gắm này rồi.',
        'cannot_self_respond' => 'Bạn không thể phản hồi yêu cầu gửi gắm của chính mình.',
        'receipts' => [
            'responded' => 'Bạn đã đề nghị giúp :pet.',
            'profile_created' => 'Chúng tôi đã tạo cho bạn một hồ sơ người hỗ trợ cơ bản. Bạn có thể bổ sung bất cứ lúc nào.',
        ],
        'og' => [
            'permanent' => ':name đang cần một mái nhà',
            'foster' => ':name đang cần nhà nuôi tạm',
            'pet_sitting' => ':name cần người trông nom',
            'fallback' => 'Gặp bé trên Meo Mai Moi và đề nghị giúp đỡ.',
            'permanent_in_city' => 'Bé :species :name ở :city đang cần một mái nhà',
            'foster_in_city' => 'Bé :species :name ở :city đang cần nhà nuôi tạm',
            'pet_sitting_in_city' => 'Bé :species :name ở :city cần người trông nom',
            'fallback_with_name' => 'Gặp bé :name trên Meo Mai Moi và đề nghị giúp đỡ.',
            'fallback_with_species' => 'Gặp bé :species :name trên Meo Mai Moi và đề nghị giúp đỡ.',
            'fallback_with_city' => 'Bé :name đang ở :city. Gặp bé trên Meo Mai Moi và đề nghị giúp đỡ.',
            'fallback_in_city' => 'Bé :species :name đang ở :city. Gặp bé trên Meo Mai Moi và đề nghị giúp đỡ.',
        ],
        'helper_profile_required' => 'Bạn cần hồ sơ người hỗ trợ để phản hồi yêu cầu gửi gắm này.',
        'invalid_helper_profile' => 'Hồ sơ người hỗ trợ đó không phải của bạn.',
        'response_cannot_accept' => 'Không thể chấp nhận phản hồi này ở trạng thái hiện tại.',
        'response_race_lost' => 'Người khác đã xử lý yêu cầu gửi gắm này trước bạn. Hãy tải lại trang để xem trạng thái hiện tại.',
        'pet_has_no_owner' => 'Thú cưng này không có chủ sở hữu đang hoạt động nên không thể bàn giao.',
        'response_cannot_cancel' => 'Không thể hủy phản hồi này ở trạng thái hiện tại.',
        'response_cannot_reject' => 'Không thể từ chối phản hồi này ở trạng thái hiện tại.',
        'unauthorized_view_responses' => 'Bạn không có quyền xem các phản hồi cho yêu cầu gửi gắm này.',
        'terms_not_found' => 'Không tìm thấy điều khoản gửi gắm.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Transfer Request Messages
    |--------------------------------------------------------------------------
    */
    'placement_questions' => [
        'submitted' => 'Cảm ơn bạn! Câu hỏi đã được gửi tới những người đang chăm sóc bé. Câu hỏi sẽ hiển thị công khai khi họ trả lời.',
        'answered' => 'Đã đăng câu trả lời.',
        'approved' => 'Đã đăng câu hỏi.',
        'hidden' => 'Đã ẩn câu hỏi khỏi trang công khai.',
        'unhidden' => 'Đã khôi phục câu hỏi.',
        'anonymous_asker' => 'Đã xóa theo yêu cầu',
        'status' => [
            'pending' => 'Đang chờ trả lời',
            'published' => 'Công khai',
            'hidden' => 'Đã ẩn',
        ],
        'errors' => [
            'listing_not_open' => 'Tin đăng này hiện không nhận câu hỏi.',
            'already_published' => 'Câu hỏi này đã công khai.',
            'nothing_to_publish' => 'Hãy viết câu trả lời, hoặc duyệt câu hỏi để đăng nguyên văn.',
            'invalid_confirmation_token' => 'Liên kết xác nhận này không còn hiệu lực. Câu hỏi của bạn vẫn đã được gửi đi.',
            'too_many_pending_questions' => 'Tin đăng này đã có rất nhiều câu hỏi chưa được trả lời. Vui lòng thử lại sau.',
            'not_public' => 'Câu hỏi này không công khai.',
        ],
        'notifications' => [
            'received' => ':name vừa đặt một câu hỏi công khai về :pet',
            'digest' => '{1} :count câu hỏi về :pet đang chờ trả lời|[2,*] :count câu hỏi về :pet đang chờ trả lời',
        ],
    ],

    'transfer' => [
        'only_pending_reject' => 'Chỉ có thể từ chối các yêu cầu đang chờ xử lý.',
        'only_pending_cancel' => 'Chỉ có thể hủy các yêu cầu đang chờ xử lý.',
        'only_pending_confirm' => 'Chỉ có thể xác nhận các yêu cầu chuyển nhượng đang chờ xử lý.',
    ],

    /*
    |--------------------------------------------------------------------------
    | City Messages
    |--------------------------------------------------------------------------
    */
    'city' => [
        'not_found' => 'Không tìm thấy thành phố.',
        'country_mismatch' => 'Thành phố đã chọn không thuộc quốc gia đã chỉ định.',
        'limit_reached' => 'Bạn đã đạt giới hạn 10 thành phố trong vòng 24 giờ. Vui lòng thử lại sau.',
        'already_exists' => 'Thành phố với tên này đã tồn tại ở quốc gia này.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Category Messages
    |--------------------------------------------------------------------------
    */
    'category' => [
        'already_exists' => 'Danh mục với tên này đã tồn tại cho loại thú cưng này.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Message/Messaging Messages
    |--------------------------------------------------------------------------
    */
    'message' => [
        'listing_not_open' => 'Tin đăng này đã đóng nên bạn không thể bắt đầu cuộc trò chuyện.',
        'verify_email_to_enquire' => 'Vui lòng xác minh địa chỉ email trước khi liên hệ với một tin đăng.',
        'too_many_enquiries' => 'Bạn đã mở khá nhiều cuộc trò chuyện mới gần đây. Vui lòng thử lại sau.',
        'unauthorized_view' => 'Bạn không có quyền xem tin nhắn này.',
        'unauthorized_mark_read' => 'Bạn không có quyền đánh dấu tin nhắn này là đã đọc.',
        'unauthorized_delete' => 'Bạn không có quyền xóa tin nhắn này.',
        'group_not_implemented' => 'Trò chuyện nhóm chưa được triển khai.',
        'only_owner_can_message' => 'Chỉ chủ sở hữu yêu cầu gửi gắm mới có thể nhắn tin cho người hỗ trợ trong yêu cầu này.',
        'group_chat_not_available_to_tokens' => 'Token API không thể mở hoặc gửi tin vào cuộc trò chuyện nhóm của yêu cầu gửi gắm.',
        'recipient_must_be_helper' => 'Người nhận phải là người hỗ trợ đã phản hồi yêu cầu gửi gắm.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Email Messages
    |--------------------------------------------------------------------------
    */
    'email' => [
        'verification_unavailable' => 'Hiện tại chúng tôi không thể gửi email xác minh. Vui lòng thử lại sau.',
        'send_failed' => 'Hiện tại chúng tôi không thể gửi email. Vui lòng thử lại sau.',
    ],

    'error_events' => [
        'store_failed' => 'Không thể lưu báo cáo lỗi.',
        'context_size' => 'Ngữ cảnh không được vượt quá 16 KB.',
        'context_string_size' => 'Mỗi chuỗi trong ngữ cảnh không được vượt quá 2000 ký tự.',
    ],

    /*
    |--------------------------------------------------------------------------
    | User Profile Messages
    |--------------------------------------------------------------------------
    */
    'profile' => [
        'no_avatar' => 'Không có ảnh đại diện để xóa.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Admin Messages
    |--------------------------------------------------------------------------
    */
    'admin' => [
        'cannot_ban_admin' => 'Không thể khóa tài khoản quản trị viên.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Impersonation Messages
    |--------------------------------------------------------------------------
    */
    'impersonation' => [
        'not_impersonating' => 'Không trong chế độ giả danh.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Unsubscribe Messages
    |--------------------------------------------------------------------------
    */
    'unsubscribe' => [
        'invalid_request' => 'Yêu cầu hủy đăng ký không hợp lệ. Liên kết có thể đã hết hạn hoặc không chính xác.',
        'all_email_success' => 'Bạn đã hủy đăng ký thành công tất cả thông báo email.',
        'type_success' => 'Bạn đã hủy đăng ký thành công loại thông báo này.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Tin nhắn Telegram Bot
    |--------------------------------------------------------------------------
    */
    'telegram' => [
        'welcome_created' => "Rất vui được gặp bạn trên :app_name! 🐈\n\nTài khoản của bạn đã sẵn sàng. Có hai cách để dùng ứng dụng — quay lại trình duyệt hoặc ở lại ngay trong Telegram.",
        'welcome_back' => "Chào mừng trở lại, :name! 👋\n\nBạn đã đăng ký. Hãy mở ứng dụng trong trình duyệt hoặc ở lại đây, trong Telegram.",
        'open_telegram_button' => 'Ở lại trong Telegram',
        'open_browser_button' => 'Mở trong trình duyệt',
        'invalid_login_handshake' => 'Yêu cầu đăng nhập trên trình duyệt đã hết hạn. Vui lòng bắt đầu lại từ trang đăng nhập.',
        'linked' => "Đã liên kết Telegram! 🎉\n\nBạn sẽ nhận thông báo từ :app_name tại đây. Có hai cách dùng ứng dụng — mở trong trình duyệt hoặc ở lại đây, trong Telegram.",
        'invite_only' => 'Hiện tại chỉ đăng ký được qua lời mời. Nếu bạn đã có tài khoản, hãy liên kết từ Cài đặt → Tài khoản trong ứng dụng.',
        'identify_error' => 'Không thể xác định tài khoản Telegram của bạn. Vui lòng thử lại.',
        'invalid_token' => "Liên kết này đã hết hạn hoặc không hợp lệ. Vui lòng vào Cài đặt → Tài khoản và nhấn \"Kết nối Telegram\" lần nữa.\n\n<a href=\":url/settings/account\">Mở cài đặt tài khoản</a>",
    ],

    /*
    |--------------------------------------------------------------------------
    | Email Messages
    |--------------------------------------------------------------------------
    */
    'emails' => [
        'app_description' => 'Meo Mai Moi là một nền tảng quản lý chăm sóc thú cưng toàn diện.',
        'subjects' => [
            'placement_question_confirmation' => 'Xác nhận email để nhận câu trả lời về :pet',
            'placement_question_answered' => 'Câu hỏi của bạn về :pet đã được trả lời',
            'placement_request_response' => 'Có phản hồi mới cho yêu cầu của bạn dành cho :pet',
            'placement_request_response_without_pet' => 'Có phản hồi mới cho yêu cầu nhận chăm sóc của bạn',
            'helper_response_accepted' => 'Tin vui! Phản hồi của bạn cho :pet đã được chấp nhận',
            'helper_response_accepted_without_pet' => 'Tin vui! Đề nghị giúp chăm sóc thú cưng của bạn đã được chấp nhận',
            'placement_ended' => 'Việc chăm sóc cho :pet đã kết thúc',
            'placement_ended_without_pet' => 'Việc nhận chăm sóc thú cưng đã kết thúc',
            'new_message' => 'Tin nhắn mới từ :sender',
            'chat_digest' => 'Bạn có :count tin nhắn mới',
            'vaccination_reminder' => 'Nhắc nhở: :pet cần tiêm phòng :vaccine :due',
            'vaccination_reminder_without_pet' => 'Nhắc nhở: thú cưng của bạn cần tiêm phòng :vaccine :due',
            'pet_birthday' => '🎂 Chúc mừng sinh nhật :pet!',
            'pet_birthday_without_pet' => '🎂 Chúc mừng sinh nhật thú cưng của bạn!',
            'pet_birthday_with_age' => '🎂 Chúc mừng sinh nhật :pet! Hôm nay tròn :age',
            'pet_birthday_without_pet_with_age' => '🎂 Chúc mừng sinh nhật thú cưng của bạn! Hôm nay tròn :age',
            'habit_reminder' => 'Nhắc nhở: hãy ghi lại :habit hôm nay',
            'helper_response_canceled' => 'Người hỗ trợ đã rút lại phản hồi cho :pet',
            'helper_response_canceled_without_pet' => 'Người hỗ trợ đã rút lại phản hồi cho yêu cầu nhận chăm sóc của bạn',
            'helper_response_rejected' => 'Cập nhật về phản hồi của bạn cho :pet',
            'helper_response_rejected_without_pet' => 'Cập nhật về đề nghị giúp chăm sóc thú cưng của bạn',
            'transfer_confirmed' => 'Đã xác nhận bàn giao cho :pet',
            'transfer_confirmed_without_pet' => 'Đã xác nhận bàn giao thú cưng của bạn',
            'email_verification' => 'Xác minh địa chỉ email - :app',
            'password_reset' => 'Đặt lại mật khẩu - :app',
            'invitation' => 'Bạn được mời! - :app',
        ],
        'placement_question_confirmation' => [
            'title' => 'Chỉ còn một bước nữa',
            'intro' => 'Bạn đã đặt một câu hỏi về :pet.',
            'explain' => 'Câu hỏi của bạn đã được gửi đi. Hãy xác nhận địa chỉ nếu bạn muốn nhận email khi có câu trả lời — chúng tôi chỉ gửi đúng một lần.',
            'button' => 'Vâng, hãy gửi câu trả lời cho tôi',
            'ignore' => 'Nếu bạn không muốn nhận phản hồi, hãy bỏ qua email này. Chúng tôi sẽ xoá địa chỉ của bạn.',
            'public_warning' => 'Xin lưu ý: câu hỏi và câu trả lời sẽ hiển thị công khai cùng với tên bạn đã nhập. Địa chỉ email của bạn không bao giờ được hiển thị.',
        ],
        'placement_question_answered' => [
            'title' => 'Bạn đã có câu trả lời',
            'intro' => 'Một người đang chăm sóc :pet đã trả lời câu hỏi của bạn.',
            'your_question' => 'Bạn đã hỏi:',
            'the_answer' => 'Câu trả lời:',
            'button' => 'Xem trên tin đăng',
            'one_off' => 'Đây là email duy nhất chúng tôi gửi về câu hỏi này.',
        ],

        'common' => [
            'hello' => 'Xin chào, :name,',
            'hello_heading' => 'Xin chào, :name',
            'hello_simple' => 'Xin chào!',
            'hi' => 'Chào :name,',
            'thanks' => 'Cảm ơn,',
            'team' => 'Đội ngũ :app',
            'best_regards' => 'Trân trọng,',
            'view_response' => 'Xem phản hồi',
            'view_message' => 'Xem tin nhắn',
            'view_messages' => 'Xem tin nhắn',
            'view_request' => 'Xem chi tiết yêu cầu',
            'view_pet' => 'Mở hồ sơ thú cưng',
            'browse_requests' => 'Xem các yêu cầu khác',
            'verify_email' => 'Xác minh email',
            'reset_password' => 'Đặt lại mật khẩu',
            'accept_invitation' => 'Chấp nhận lời mời',
            'unsubscribe' => 'Hủy đăng ký',
            'sent_from' => 'Email này được gửi từ :app',
            'notification_preferences_footer_before' => 'Bạn có thể quản lý thông báo trên trang',
            'notification_preferences_settings' => 'Cài đặt',
            'notification_preferences_footer_middle' => ', hoặc ngay lập tức',
            'notification_preferences_footer_after' => 'khỏi tất cả thông báo email tại đây.',
            'button_trouble' => 'Nếu bạn gặp sự cố khi nhấp vào nút ":action", hãy sao chép và dán URL bên dưới vào trình duyệt web của bạn:',
            'footer_text' => 'Hãy nhớ phản hồi sớm để duy trì liên lạc với những người hỗ trợ tiềm năng.',
            'your_pet' => 'thú cưng của bạn',
            'a_pet' => 'một thú cưng',
            'the_pet' => 'thú cưng',
            'someone' => 'Ai đó',
            'a_vaccine' => 'vắc-xin',
            'soon' => 'sớm',
            'type' => 'Loại:',
            'location' => 'Vị trí:',
            'age' => 'Tuổi:',
            'years_old' => ':count tuổi',
            'status' => 'Trạng thái:',
        ],
        'verification' => [
            'title' => 'Xác minh địa chỉ email của bạn',
            'welcome' => 'Chào mừng đến với :app!',
            'thanks_registering' => 'Cảm ơn bạn đã đăng ký với :app! Để hoàn tất đăng ký và bắt đầu quản lý việc chăm sóc thú cưng của bạn, vui lòng xác minh địa chỉ email bằng cách nhấp vào nút bên dưới.',
            'expire' => 'Liên kết xác minh này sẽ hết hạn sau :minutes phút vì lý do bảo mật.',
            'ignore' => 'Nếu bạn không tạo tài khoản với :app, bạn có thể bỏ qua email này.',
        ],
        'password_reset' => [
            'title' => 'Yêu cầu đặt lại mật khẩu',
            'intro' => 'Chúng tôi đã nhận được yêu cầu đặt lại mật khẩu cho tài khoản :app của bạn.',
            'account' => 'Tài khoản:',
            'requested_at' => 'Thời gian yêu cầu:',
            'click_button' => 'Nhấp vào nút bên dưới để đặt lại mật khẩu:',
            'notice_title' => 'Thông báo bảo mật:',
            'notice_expire' => 'Liên kết này sẽ hết hạn sau :minutes phút',
            'notice_ignore' => 'Nếu bạn không yêu cầu đặt lại, vui lòng bỏ qua email này',
            'notice_safety' => 'Mật khẩu của bạn sẽ không thay đổi trừ khi bạn nhấp vào liên kết trên',
            'support' => 'Nếu bạn gặp khó khăn khi truy cập tài khoản hoặc không yêu cầu đặt lại mật khẩu, vui lòng liên hệ với đội ngũ hỗ trợ của chúng tôi.',
            'sent_from' => 'Email này được gửi từ :app',
            'unsubscribe_notice' => 'Nếu bạn không còn muốn nhận những email này, vui lòng cập nhật tùy chọn tài khoản hoặc liên hệ hỗ trợ.',
        ],
        'invitation' => [
            'title' => '🎉 Bạn được mời!',
            'intro' => ':inviter đã mời bạn tham gia :app.',
            'community' => 'Chúng tôi đang xây dựng một cộng đồng tuyệt vời và rất mong bạn cùng tham gia!',
            'notes_title' => 'Lưu ý quan trọng:',
            'note_personal' => 'Lời mời này là dành riêng cho bạn và không thể chia sẻ',
            'note_expire' => 'Liên kết lời mời sẽ hết hạn nếu không được sử dụng',
            'note_questions' => 'Nếu bạn có bất kỳ câu hỏi nào, chỉ cần trả lời email này',
            'closing' => 'Chúng tôi rất mong được chào đón bạn gia nhập cộng đồng!',
        ],
        'helper_response_accepted' => [
            'greeting' => 'Tin vui đây, :name!',
            'intro' => 'Phản hồi giúp đỡ của bạn đã được chấp nhận! Chủ nuôi đã chọn bạn để chăm sóc thú cưng.',
            'about_pet' => 'Thông tin về :name:',
            'request_details' => '✓ Chi tiết yêu cầu:',
            'start_date' => 'Ngày bắt đầu:',
            'end_date' => 'Ngày kết thúc:',
            'special_notes' => 'Lưu ý đặc biệt:',
            'next_steps' => 'Chủ nuôi sẽ sớm liên hệ với bạn để thống nhất việc bàn giao. Vui lòng chuẩn bị những việc sau:',
            'checklist_title' => 'Danh sách chuẩn bị:',
            'checklist_space' => 'Chuẩn bị không gian an toàn và thoải mái cho :pet',
            'checklist_space_without_pet' => 'Chuẩn bị không gian an toàn và thoải mái cho thú cưng',
            'checklist_supplies' => 'Chuẩn bị đầy đủ nhu yếu phẩm (thức ăn, cát vệ sinh, đồ chơi)',
            'checklist_medical' => 'Xem lại các hướng dẫn y tế hoặc chăm sóc từ chủ nuôi',
            'checklist_logistics' => 'Phối hợp các vấn đề vận chuyển/giao nhận',
            'checklist_contact' => 'Trao đổi thông tin liên lạc để duy trì trao đổi',
            'closing' => 'Cảm ơn bạn đã mở lòng và đón :pet về chăm sóc khi cần. Lòng tốt của bạn mang lại thay đổi ý nghĩa!',
            'closing_without_pet' => 'Cảm ơn bạn đã mở lòng và đón thú cưng cần giúp đỡ về chăm sóc. Lòng tốt của bạn mang lại thay đổi ý nghĩa!',
        ],
        'helper_response_canceled' => [
            'intro' => 'Một người hỗ trợ đã rút lại phản hồi cho yêu cầu của bạn.',
            'status_active' => 'Trạng thái: Yêu cầu của bạn vẫn đang hoạt động',
            'reason' => ':helper đã quyết định rút lại phản hồi. Điều này có thể do hoàn cảnh cá nhân hoặc sự cố về lịch trình.',
            'next_steps_title' => 'Tiếp theo bạn có thể làm gì?',
            'next_steps_intro' => 'Yêu cầu của bạn vẫn được mở và những người khác vẫn có thể phản hồi. Bạn có thể:',
            'next_step_review' => 'Xem xét các phản hồi hiện có khác',
            'next_step_wait' => 'Chờ đợi phản hồi mới từ những người hỗ trợ khác',
            'next_step_update' => 'Cập nhật lại chi tiết yêu cầu nếu cần thiết',
            'view_request' => 'Xem yêu cầu của bạn',
        ],
        'helper_response_rejected' => [
            'intro' => 'Cảm ơn bạn đã quan tâm giúp đỡ. Mặc dù phản hồi của bạn không được chọn lần này, chúng tôi rất trân trọng sự sẵn lòng của bạn.',
            'explanation' => 'Đề nghị giúp chăm sóc :pet của bạn đã bị từ chối.',
            'explanation_without_pet' => 'Đề nghị giúp chăm sóc thú cưng của bạn đã bị từ chối.',
            'encouragement_title' => 'Đừng nản lòng nhé!',
            'encouragement_text' => 'Sự sẵn lòng giúp đỡ của bạn rất đáng quý, và còn rất nhiều thú cưng khác cần những người quan tâm như bạn. Chúng tôi khuyến khích bạn:',
            'encouragement_browse' => 'Tiếp tục tìm kiếm các yêu cầu khác',
            'encouragement_profile' => 'Luôn cập nhật và duy trì hoạt động cho hồ sơ người hỗ trợ của bạn',
            'encouragement_types' => 'Xem xét các loại hình giúp đỡ khác nhau (nuôi tạm, nhận nuôi, chăm sóc ngắn hạn)',
            'mission' => 'Mọi thú cưng đều xứng đáng có một mái ấm yêu thương, và đóng góp của bạn cho cộng đồng giúp điều đó trở thành hiện thực. Cảm ơn bạn đã cùng chúng tôi giúp đỡ những động vật cần được hỗ trợ.',
            'stay_connected' => 'Giữ kết nối: Hãy chú ý theo dõi các yêu cầu mới phù hợp với sở thích của bạn. Sự kết hợp hoàn hảo có thể đang ở ngay gần đó!',
        ],
        'new_message' => [
            'intro' => 'Bạn vừa nhận được một tin nhắn mới từ :sender.',
        ],
        'chat_digest' => [
            'intro' => 'Bạn có :count tin nhắn chưa đọc đang chờ.',
            'message_count' => ':count tin nhắn',
        ],
        'pet_birthday' => [
            'title' => '🎂 Chúc mừng sinh nhật!',
            'intro' => 'Hôm nay là một ngày đặc biệt! :pet đang mừng sinh nhật (:age)!',
            'intro_without_pet' => 'Hôm nay là một ngày đặc biệt! Thú cưng của bạn đang mừng sinh nhật (:age)!',
            'intro_no_age' => 'Hôm nay là một ngày đặc biệt! :pet đang mừng sinh nhật!',
            'intro_no_age_without_pet' => 'Hôm nay là một ngày đặc biệt! Thú cưng của bạn đang mừng sinh nhật!',
            'celebrate' => 'Đừng quên ăn mừng cùng chúng nhé! 🎉',
            'view_profile' => 'Bạn có thể xem hồ sơ của :pet tại đây:',
            'unsubscribe_notice' => 'Nếu bạn không muốn nhận những nhắc nhở này nữa, bạn có thể quản lý tùy chọn tại đây:',
        ],
        'placement_ended' => [
            'intro' => 'Việc chăm sóc đã kết thúc.',
            'status_returned' => 'Trạng thái: Đã trả về cho chủ nuôi',
            'explanation' => 'Chủ nuôi đã đánh dấu :pet đã được trả về, và việc chăm sóc hiện đã hoàn tất. Cảm ơn sự tận tâm và chăm sóc của bạn trong thời gian qua!',
            'explanation_without_pet' => 'Chủ nuôi đã xác nhận thú cưng được trả về và việc chăm sóc đã hoàn tất. Cảm ơn sự tận tâm của bạn!',
            'thanks_helping' => 'Cảm ơn bạn đã giúp đỡ!',
            'contribution' => 'Đóng góp của bạn đã tạo nên sự khác biệt thực sự. Những người chủ nuôi như bạn giúp cộng đồng của chúng ta mạnh mẽ hơn.',
            'next_steps_intro' => 'Hãy cân nhắc giúp đỡ cho các yêu cầu trong tương lai',
            'next_step_profile' => 'Giữ cho hồ sơ của bạn luôn cập nhật',
            'next_step_share' => 'Chia sẻ trải nghiệm của bạn với những người khác',
            'closing' => 'Cảm ơn bạn đã là một phần của cộng đồng chăm sóc thú cưng của chúng tôi!',
        ],
        'placement_request_response' => [
            'intro' => 'Tin vui! Bạn vừa nhận được một phản hồi mới cho yêu cầu của bạn dành cho :pet.',
            'helper_intro' => ':helper đã phản hồi yêu cầu của bạn.',
            'helper_interest' => 'Họ đang quan tâm đến việc giúp đỡ :pet.',
            'helper_details_title' => 'Chi tiết về người hỗ trợ:',
            'helper_available' => 'Sẵn sàng để:',
            'helper_foster_adopt' => 'Nuôi tạm và Nhận nuôi',
            'helper_foster' => 'Nuôi tạm',
            'helper_adopt' => 'Nhận nuôi',
            'helper_experience' => 'Kinh nghiệm:',
            'fallback_intro' => 'Ai đó đã phản hồi yêu cầu của bạn và quan tâm đến việc giúp đỡ thú cưng của bạn.',
            'closing' => 'Bạn có thể xem hồ sơ của họ và phản hồi bằng cách truy cập trang yêu cầu của bạn.',
        ],
        'transfer_confirmed' => [
            'intro' => 'Tin vui! Việc bàn giao thú cưng đã được xác nhận.',
            'placement_type' => 'Loại hình chăm sóc:',
            'confirmation' => ':helper đã xác nhận rằng họ đã nhận :pet.',
            'confirmation_without_pet' => ':helper đã xác nhận rằng họ đã nhận thú cưng của bạn.',
            'complete_title' => 'Hoàn tất bàn giao!',
            'active_intro' => 'Việc gửi gắm đã bắt đầu. Bạn có thể trao đổi với người hỗ trợ qua hệ thống tin nhắn của ứng dụng nếu cần chia sẻ thông tin về lịch chăm sóc của :pet.',
            'active_intro_without_pet' => 'Việc nhận chăm sóc đã bắt đầu. Bạn có thể nhắn tin cho người hỗ trợ trong ứng dụng để trao đổi về việc chăm sóc thú cưng.',
            'closing' => 'Cảm ơn bạn đã sử dụng nền tảng của chúng tôi để tìm kiếm sự chăm sóc tốt nhất cho thú cưng của mình.',
        ],
        'vaccination_reminder' => [
            'title' => 'Nhắc nhở tiêm phòng',
            'intro' => 'Xin nhắc bạn rằng :pet đến hạn tiêm :vaccine vào ngày :date.',
            'intro_without_pet' => 'Xin nhắc bạn rằng thú cưng của bạn đến hạn tiêm :vaccine vào ngày :date.',
            'due_soon' => 'Xin nhắc bạn rằng :pet sắp đến hạn tiêm :vaccine.',
            'due_soon_without_pet' => 'Xin nhắc bạn rằng thú cưng của bạn sắp đến hạn tiêm :vaccine.',
            'notes' => 'Ghi chú:',
            'view_health' => 'Bạn có thể xem hồ sơ sức khỏe của :pet tại đây:',
            'view_health_without_pet' => 'Bạn có thể xem hồ sơ sức khỏe thú cưng của bạn tại đây:',
            'unsubscribe_notice' => 'Nếu bạn không muốn nhận những nhắc nhở này nữa, bạn có thể quản lý tùy chọn tại đây:',
        ],
        'habit_reminder' => [
            'title' => 'Nhắc nhở thói quen',
            'intro' => 'Đây là lời nhắc ghi lại :habit cho ngày :date.',
        ],
    ],
    'seo' => [
        'questions' => 'Câu hỏi và câu trả lời',
        'awaiting_answer' => 'Chưa có câu trả lời',
        'default_description' => 'Nền tảng miễn phí để cứu trợ, tìm nhà mới và chăm sóc thú cưng hằng ngày.',
        'landing' => [
            'title' => 'Meo Mai Moi: cứu trợ, tìm nhà mới và chăm sóc thú cưng',
            'description' => 'Tìm nhà cho thú cưng được cứu hộ, nhận nuôi tạm thời hoặc trông giữ và lưu hồ sơ sức khỏe tại một nơi. Miễn phí, không giới hạn.',
        ],
        'placements' => [
            'title' => 'Thú cưng đang tìm nhà',
            'description' => 'Tin đăng từ chủ nuôi và nhóm cứu trợ: nhận nuôi lâu dài, chăm sóc tạm thời và trông giữ thú cưng.',
        ],
        'city' => [
            'title' => 'Nhận nuôi thú cưng ở :city',
            'title_with_species' => 'Thú cưng cần tìm nhà ở :city (:species)',
            'title_by_type' => [
                'cat' => 'Nhận nuôi mèo ở :city',
                'dog' => 'Nhận nuôi chó ở :city',
            ],
            'description' => 'Tin đăng ở :city từ chủ nuôi và nhóm cứu trợ: nhận nuôi lâu dài, chăm sóc tạm thời và trông giữ thú cưng.',
        ],
        'helpers' => [
            'title' => 'Những người sẵn sàng giúp đỡ',
            'description' => 'Những người gần bạn sẵn sàng nhận nuôi tạm thời, trông giữ hoặc tình nguyện đón thú cưng về chăm sóc.',
        ],
        'helper_profile' => [
            'title' => 'Một người ở :location sẵn sàng giúp đỡ',
            'title_without_location' => 'Một người sẵn sàng giúp chăm sóc thú cưng',
            'description' => 'Hồ sơ người hỗ trợ trên Meo Mai Moi. Hãy liên hệ về việc chăm sóc tạm thời, trông giữ hoặc nhận nuôi.',
        ],
        'pet' => [
            'photo_alt' => 'Ảnh của :name',
            'title' => ':name trên Meo Mai Moi',
            'title_with_location' => ':name ở :location',
            'description' => 'Gặp :name trên Meo Mai Moi và ngỏ ý giúp đỡ.',
        ],
    ],
];
