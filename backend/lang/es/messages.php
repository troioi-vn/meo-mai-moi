<?php

declare(strict_types=1);

return [
    'sharing' => ['user_not_suggested' => 'Esta persona ya no está disponible como sugerencia.'],
    'enums' => [
        'placement_request_type' => [
            'foster_paid' => 'Hogar temporal (pagado)',
            'foster_free' => 'Hogar temporal (gratis)',
            'permanent' => 'Adopción',
            'pet_sitting' => 'Cuidado de mascotas',
        ],
        'placement_request_status' => [
            'open' => 'Abierta',
            'fulfilled' => 'Completada',
            'pending_transfer' => 'Pendiente de entrega',
            'active' => 'Activa',
            'finalized' => 'Finalizada',
            'expired' => 'Vencida',
            'cancelled' => 'Cancelada',
        ],
    ],

    /*
    |--------------------------------------------------------------------------
    | General Messages
    |--------------------------------------------------------------------------
    */
    'success' => 'Operación completada.',
    'error' => 'Ocurrió un error.',
    'not_found' => 'Recurso no encontrado.',
    'unauthorized' => 'No tienes autorización para realizar esta acción.',
    'forbidden' => 'Acceso prohibido.',
    'unauthenticated' => 'No has iniciado sesión.',
    'idempotency' => [
        'unauthenticated' => 'Una clave de idempotencia requiere un usuario con sesión iniciada.',
        'conflict' => 'Esta clave de idempotencia ya se usó con una solicitud diferente.',
        'in_progress' => 'Todavía se está procesando una solicitud con esta clave de idempotencia. Inténtalo más tarde.',
    ],
    'offline' => [
        'version_conflict' => 'Este registro cambió en el servidor desde tu edición sin conexión. Revisa el conflicto antes de volver a sincronizar.',
    ],
    'image_preview' => '📷 Imagen',

    /*
    |--------------------------------------------------------------------------
    | Auth Messages
    |--------------------------------------------------------------------------
    */
    'auth' => [
        'login_success' => 'Sesión iniciada.',
        'logout_success' => 'Sesión cerrada.',
        'register_success' => 'Cuenta creada.',
        'password_updated' => 'Contraseña actualizada.',
        'password_reset_sent' => 'Enviamos el enlace para restablecer la contraseña.',
        'password_reset_success' => 'Contraseña restablecida.',
        'email_verified' => 'Correo electrónico verificado.',
        'verification_sent' => 'Enviamos el correo de verificación.',
        'email_already_verified' => 'El correo electrónico ya está verificado.',
        'invalid_verification_link' => 'Enlace de verificación no válido.',
        'expired_verification_link' => 'El enlace de verificación no es válido o ya venció.',
        'invalid_credentials' => 'Credenciales incorrectas.',
        'account_banned' => 'Tu cuenta está bloqueada.',
        'email_not_verified' => 'Verifica tu correo electrónico.',
        'two_factor_required' => 'Se requiere la autenticación en dos pasos.',
        'two_factor_invalid' => 'El código de autenticación en dos pasos no es válido.',
        'account_deleted' => 'Tu cuenta se eliminó.',
        'password_incorrect' => 'La contraseña es incorrecta.',
        'email_change_forbidden_verified' => 'El correo electrónico no se puede cambiar después de verificarlo.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Pet Messages
    |--------------------------------------------------------------------------
    */
    'pets' => [
        'created' => 'Mascota creada.',
        'updated' => 'Mascota actualizada.',
        'deleted' => 'Mascota eliminada.',
        'not_found' => 'Mascota no encontrada.',
        'archived' => 'Mascota archivada.',
        'unarchived' => 'Mascota restaurada.',
        'photo_uploaded' => 'Foto subida.',
        'photo_deleted' => 'Foto eliminada.',
        'photo_not_found' => 'Foto no encontrada.',
        'microchip_created' => 'Registro de microchip creado.',
        'microchip_updated' => 'Registro de microchip actualizado.',
        'microchip_deleted' => 'Registro de microchip eliminado.',
        'photo_set_primary' => 'Foto principal actualizada.',
        'relationship_added' => 'Relación agregada.',
        'relationship_updated' => 'Relación actualizada.',
        'relationship_removed' => 'Relación eliminada.',
        'cannot_remove_owner' => 'No se puede eliminar la relación de dueño.',
        'already_has_relationship' => 'El usuario ya tiene esta relación con la mascota.',
        'no_relationship' => 'No tienes una relación activa con esta mascota.',
        'last_owner_cannot_leave' => 'No puedes salir porque esta mascota no tiene otro dueño.',
        'left' => 'Ya no tienes acceso a esta mascota.',
        'user_removed' => 'El usuario ya no tiene acceso a esta mascota.',
        'cannot_assign_self' => 'No puedes asignarte a esta mascota.',
        'cannot_downgrade_relationship' => 'Este usuario ya tiene un acceso igual o superior a esta mascota.',
        'not_public' => 'El perfil de esta mascota no es público.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Medical Records Messages
    |--------------------------------------------------------------------------
    */
    'medical' => [
        'created' => 'Registro médico creado.',
        'updated' => 'Registro médico actualizado.',
        'deleted' => 'Registro médico eliminado.',
        'not_found' => 'Registro médico no encontrado.',
    ],
    'habits' => [
        'created' => 'Hábito creado.',
        'updated' => 'Hábito actualizado.',
        'deleted' => 'Hábito eliminado.',
        'archived' => 'Hábito archivado.',
        'unarchived' => 'Hábito restaurado.',
        'entries_saved' => 'Registros del hábito guardados.',
        'must_own_all_selected_pets' => 'Debes ser dueño actual de todas las mascotas seleccionadas.',
        'integer_scale_requires_bounds' => 'Los hábitos con escala numérica requieren un valor mínimo y uno máximo.',
        'value_type_locked' => 'El tipo de registro del hábito no se puede cambiar después de crearlo.',
        'yes_no_cannot_define_bounds' => 'Los hábitos de sí/no no pueden tener límites numéricos.',
        'reminder_time_required' => 'La hora es obligatoria cuando los recordatorios están activados.',
        'only_creator_can_change_pet_list' => 'Solo quien creó el hábito puede cambiar la lista de mascotas.',
        'pet_not_accessible' => 'No hay acceso a esa mascota en este hábito.',
        'future_dates_not_allowed' => 'No se pueden registrar hábitos en fechas futuras.',
        'invalid_yes_no_value' => 'Los hábitos de sí/no solo aceptan los valores 0 o 1.',
        'invalid_scale_value' => 'El valor debe estar entre :min y :max.',
        'default_name' => 'hábito',
        'open_habit' => 'Abrir hábito',
    ],

    /*
    |--------------------------------------------------------------------------
    | Helper Profile Messages
    |--------------------------------------------------------------------------
    */
    'helper' => [
        'created' => 'Perfil de ayudante creado.',
        'updated' => 'Perfil de ayudante actualizado.',
        'deleted' => 'Perfil de ayudante eliminado.',
        'not_found' => 'Perfil de ayudante no encontrado.',
        'archived' => 'Perfil de ayudante archivado.',
        'unarchived' => 'Perfil de ayudante restaurado.',
        'cannot_archive_with_requests' => 'No se puede archivar un perfil asociado a solicitudes de hogar.',
        'cannot_delete_with_requests' => 'No se puede eliminar un perfil asociado a solicitudes de hogar.',
        'only_archived_can_be_restored' => 'Solo se pueden restaurar perfiles archivados.',
        'cities_not_found' => 'No se encontraron una o más ciudades.',
        'city_country_mismatch' => 'La ciudad :name no pertenece al país indicado.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Storage Messages
    |--------------------------------------------------------------------------
    */
    'storage' => [
        'limit_exceeded' => 'Alcanzaste el límite de almacenamiento. Pásate a Premium para obtener 5 GB.',
    ],

    'api' => [
        'token_ability_forbidden' => 'Este token de acceso personal no tiene el permiso requerido: :ability.',
        'token_management_session_only' => 'Los tokens de API solo se pueden administrar desde un navegador con la sesión iniciada.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Notification Messages
    |--------------------------------------------------------------------------
    */
    'push_subscriptions' => [
        'endpoint_in_use' => 'Esta suscripción push pertenece a otro usuario.',
    ],
    'notifications' => [
        'preferences_updated' => 'Preferencias de notificaciones actualizadas.',
        'marked_read' => 'Notificación marcada como leída.',
        'all_marked_read' => 'Todas las notificaciones se marcaron como leídas.',
        'groups' => [
            'placement_owner' => 'Tus solicitudes de hogar',
            'placement_helper' => 'Tus respuestas a solicitudes',
            'pet_reminders' => 'Recordatorios de mascotas',
            'account' => 'Cuenta',
            'messaging' => 'Mensajes',
            'activity' => 'Tu actividad',
            'other' => 'Otras',
        ],
        'types' => [
            'placement_question_received' => [
                'label' => 'Nueva pregunta pública',
                'description' => 'Cuando alguien hace una pregunta pública sobre una mascota que publicaste',
            ],
            'own_placement_response' => [
                'label' => 'Respondiste a una solicitud',
                'description' => 'Un registro de las ofertas que hiciste',
            ],
            'helper_profile_auto_created' => [
                'label' => 'Creamos tu perfil de ayudante',
                'description' => 'Cuando creamos un perfil básico para que puedas responder',
            ],
            'placement_request_response' => [
                'label' => 'Nueva respuesta a tu solicitud',
                'description' => 'Cuando alguien responde a tu solicitud de hogar',
            ],
            'helper_response_accepted' => [
                'label' => 'Aceptaron tu respuesta',
                'description' => 'Cuando el dueño de una mascota acepta tu respuesta',
            ],
            'helper_response_rejected' => [
                'label' => 'Rechazaron tu respuesta',
                'description' => 'Cuando el dueño de una mascota rechaza tu respuesta',
            ],
            'helper_response_canceled' => [
                'label' => 'Un ayudante retiró su respuesta',
                'description' => 'Cuando un ayudante retira su respuesta',
            ],
            'transfer_confirmed' => [
                'label' => 'Entrega de la mascota confirmada',
                'description' => 'Cuando un ayudante confirma que recibió a una mascota',
            ],
            'placement_ended' => [
                'label' => 'El cuidado terminó',
                'description' => 'Cuando termina un cuidado en el que participaste',
            ],
            'vaccination_reminder' => [
                'label' => 'Próxima vacuna',
                'description' => 'Recordatorios cuando se acerca la fecha de una vacuna',
            ],
            'pet_birthday' => [
                'label' => 'Cumpleaños de la mascota',
                'description' => 'Notificaciones en el cumpleaños de tu mascota',
            ],
            'habit_reminder' => [
                'label' => 'Recordatorio de hábito',
                'description' => 'Recordatorios para registrar tus hábitos',
            ],
            'email_verification' => [
                'label' => 'Verificación de correo',
                'description' => 'Correos para verificar tu dirección',
            ],
            'system_announcement' => [
                'label' => 'Anuncios del sistema',
                'description' => 'Novedades y anuncios importantes de la plataforma',
            ],
            'new_message' => [
                'label' => 'Nuevo mensaje',
                'description' => 'Cuando recibes un mensaje nuevo',
            ],
            'chat_digest' => [
                'label' => 'Resumen de chats',
                'description' => 'Resumen periódico de los mensajes sin leer',
            ],
            'placement_request' => [
                'label' => 'Solicitud de hogar',
            ],
            'transfer_accepted' => [
                'label' => 'Entrega aceptada',
            ],
        ],
        'actions' => [
            'city_unapprove' => [
                'label' => 'Retirar aprobación',
                'confirm_title' => '¿Retirar la aprobación de esta ciudad?',
                'confirm_description' => 'La ciudad dejará de estar disponible para los usuarios normales hasta que se vuelva a aprobar.',
                'disabled_not_found' => 'Ciudad no encontrada',
                'disabled_already' => 'Ya no está aprobada',
                'success' => 'Se retiró la aprobación de la ciudad',
                'already_unapproved' => 'La ciudad ya no estaba aprobada',
            ],
        ],
    ],

    /*
    |--------------------------------------------------------------------------
    | Chat Messages
    |--------------------------------------------------------------------------
    */
    'chat' => [
        'created' => 'Chat creado.',
        'message_sent' => 'Mensaje enviado.',
        'not_found' => 'Chat no encontrado.',
        'cannot_message_self' => 'No puedes enviarte mensajes a ti mismo.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Locale Messages
    |--------------------------------------------------------------------------
    */
    'locale' => [
        'updated' => 'Preferencia de idioma actualizada.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Placement Request Messages
    |--------------------------------------------------------------------------
    */
    'placement' => [
        'not_found' => 'Solicitud de hogar no encontrada.',
        'not_active' => 'Esta solicitud de hogar ya no está activa.',
        'unauthorized_create' => 'No tienes autorización para crear una solicitud de hogar para esta mascota.',
        'already_exists' => 'Ya existe una solicitud de hogar activa de este tipo para esta mascota.',
        'only_owner_can_finalize' => 'Solo el dueño de la mascota puede finalizar esta solicitud de hogar.',
        'only_active_can_finalize' => 'Solo se pueden finalizar solicitudes de hogar activas.',
        'only_temporary_can_finalize' => 'Solo los cuidados temporales se pueden finalizar de esta manera.',
        'only_owner_can_cancel' => 'Solo el dueño de la mascota puede cancelar esta solicitud de hogar.',
        'only_open_can_cancel' => 'Solo se pueden cancelar solicitudes de hogar abiertas.',
        'only_owner_can_reopen' => 'Solo el dueño de la mascota puede volver a abrir esta solicitud de hogar.',
        'only_closed_can_reopen' => 'Solo se pueden volver a abrir solicitudes de hogar canceladas o vencidas.',
        'cannot_respond' => 'No puedes responder a esta solicitud de hogar en este momento.',
        'already_responded' => 'Ya respondiste a esta solicitud de hogar.',
        'cannot_self_respond' => 'No puedes responder a tu propia solicitud de hogar.',
        'receipts' => [
            'responded' => 'Ofreciste ayuda para :pet.',
            'profile_created' => 'Creamos un perfil de ayudante básico para ti. Puedes agregar más información cuando quieras.',
        ],
        'og' => [
            'permanent' => ':name busca hogar',
            'foster' => ':name busca hogar temporal',
            'pet_sitting' => ':name necesita cuidado temporal',
            'fallback' => 'Visita Meo Mai Moi y ofrece tu ayuda.',
            'permanent_in_city' => ':name (:species) busca hogar en :city',
            'foster_in_city' => ':name (:species) busca hogar temporal en :city',
            'pet_sitting_in_city' => ':name (:species) necesita cuidado temporal en :city',
            'fallback_with_name' => 'Conoce a :name en Meo Mai Moi y ofrece tu ayuda.',
            'fallback_with_species' => 'Conoce a :name (:species) en Meo Mai Moi y ofrece tu ayuda.',
            'fallback_with_city' => 'Conoce a :name, en :city, en Meo Mai Moi y ofrece tu ayuda.',
            'fallback_in_city' => 'Conoce a :name (:species, :city) en Meo Mai Moi y ofrece tu ayuda.',
        ],
        'helper_profile_required' => 'Necesitas un perfil de ayudante para responder a esta solicitud de hogar.',
        'invalid_helper_profile' => 'Ese perfil de ayudante no es tuyo.',
        'response_cannot_accept' => 'Esta respuesta no se puede aceptar en su estado actual.',
        'response_race_lost' => 'Otra persona actuó antes sobre esta solicitud de hogar. Recarga la página para ver su estado actual.',
        'pet_has_no_owner' => 'Esta mascota no tiene un dueño activo, así que no se puede hacer la entrega.',
        'response_cannot_cancel' => 'Esta respuesta no se puede cancelar en su estado actual.',
        'response_cannot_reject' => 'Esta respuesta no se puede rechazar en su estado actual.',
        'unauthorized_view_responses' => 'No tienes autorización para ver las respuestas de esta solicitud de hogar.',
        'terms_not_found' => 'No se encontraron los términos de las solicitudes de hogar.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Transfer Request Messages
    |--------------------------------------------------------------------------
    */
    'placement_questions' => [
        'submitted' => '¡Gracias! Enviamos tu pregunta a quienes cuidan a esta mascota. Será pública cuando la respondan.',
        'answered' => 'Respuesta publicada.',
        'approved' => 'Pregunta publicada.',
        'hidden' => 'La pregunta ya no es visible para el público.',
        'unhidden' => 'Pregunta restaurada.',
        'anonymous_asker' => 'Nombre eliminado a petición de la persona',
        'status' => [
            'pending' => 'Esperando respuesta',
            'published' => 'Pública',
            'hidden' => 'Oculta',
        ],
        'errors' => [
            'listing_not_open' => 'Esta publicación no acepta preguntas en este momento.',
            'already_published' => 'Esta pregunta ya es pública.',
            'nothing_to_publish' => 'Escribe una respuesta o aprueba la pregunta para publicarla tal como está.',
            'invalid_confirmation_token' => 'Este enlace de confirmación ya no es válido, pero tu pregunta sí se envió.',
            'too_many_pending_questions' => 'Esta publicación ya tiene muchas preguntas sin responder. Inténtalo más tarde.',
            'not_public' => 'Esta pregunta no es pública.',
        ],
        'notifications' => [
            'received' => ':name hizo una pregunta pública sobre :pet',
            'digest' => '{1} :count pregunta sobre :pet espera una respuesta|[2,*] :count preguntas sobre :pet esperan una respuesta',
        ],
    ],

    'transfer' => [
        'only_pending_reject' => 'Solo se pueden rechazar solicitudes pendientes.',
        'only_pending_cancel' => 'Solo se pueden cancelar solicitudes pendientes.',
        'only_pending_confirm' => 'Solo se pueden confirmar entregas pendientes.',
    ],

    /*
    |--------------------------------------------------------------------------
    | City Messages
    |--------------------------------------------------------------------------
    */
    'city' => [
        'not_found' => 'Ciudad no encontrada.',
        'country_mismatch' => 'La ciudad seleccionada no pertenece al país indicado.',
        'limit_reached' => 'Alcanzaste el límite de 10 ciudades cada 24 horas. Inténtalo más tarde.',
        'already_exists' => 'Ya existe una ciudad con este nombre en este país.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Category Messages
    |--------------------------------------------------------------------------
    */
    'category' => [
        'already_exists' => 'Ya existe una categoría con este nombre para este tipo de mascota.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Message/Messaging Messages
    |--------------------------------------------------------------------------
    */
    'message' => [
        'listing_not_open' => 'Esta publicación está cerrada, así que no puedes iniciar una conversación sobre ella.',
        'verify_email_to_enquire' => 'Verifica tu correo electrónico antes de escribir a una publicación.',
        'too_many_enquiries' => 'Iniciaste muchas conversaciones nuevas hace poco. Inténtalo más tarde.',
        'unauthorized_view' => 'No tienes autorización para ver este mensaje.',
        'unauthorized_mark_read' => 'No tienes autorización para marcar este mensaje como leído.',
        'unauthorized_delete' => 'No tienes autorización para eliminar este mensaje.',
        'group_not_implemented' => 'Los chats de grupo aún no están disponibles.',
        'only_owner_can_message' => 'Solo quien creó la solicitud de hogar puede escribir a los ayudantes de esta solicitud.',
        'group_chat_not_available_to_tokens' => 'Los tokens de API no pueden abrir un chat de solicitud de un grupo ni escribir en él.',
        'recipient_must_be_helper' => 'El destinatario debe ser un ayudante que haya respondido a la solicitud de hogar.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Email Messages
    |--------------------------------------------------------------------------
    */
    'emails' => [
        'app_description' => 'Meo Mai Moi es una plataforma integral para el cuidado de mascotas',
        'subjects' => [
            'placement_question_confirmation' => 'Confirma tu correo para recibir noticias sobre :pet',
            'placement_question_answered' => 'Respondieron tu pregunta sobre :pet',
            'placement_request_response' => 'Nueva respuesta a tu solicitud de hogar para :pet',
            'placement_request_response_without_pet' => 'Nueva respuesta a la solicitud de hogar para tu mascota',
            'helper_response_accepted' => '¡Buenas noticias! Aceptaron tu respuesta para :pet',
            'helper_response_accepted_without_pet' => '¡Buenas noticias! Aceptaron tu oferta de ayuda para una mascota',
            'placement_ended' => 'Terminó el cuidado de :pet',
            'placement_ended_without_pet' => 'Terminó el cuidado de la mascota',
            'new_message' => 'Nuevo mensaje de :sender',
            'chat_digest' => 'Mensajes nuevos: :count',
            'vaccination_reminder' => 'Recordatorio para :pet: :vaccine, :due',
            'vaccination_reminder_without_pet' => 'Recordatorio para tu mascota: :vaccine, :due',
            'pet_birthday' => '🎂 ¡Feliz cumpleaños, :pet!',
            'pet_birthday_without_pet' => '🎂 ¡Feliz cumpleaños a tu mascota!',
            'pet_birthday_with_age' => '🎂 ¡Feliz cumpleaños, :pet! Hoy cumple :age',
            'pet_birthday_without_pet_with_age' => '🎂 ¡Feliz cumpleaños a tu mascota! Hoy cumple :age',
            'habit_reminder' => 'Recordatorio: registra :habit hoy',
            'helper_response_canceled' => 'Un ayudante retiró su respuesta para :pet',
            'helper_response_canceled_without_pet' => 'Un ayudante retiró su respuesta a tu solicitud de hogar',
            'helper_response_rejected' => 'Novedades sobre tu respuesta para :pet',
            'helper_response_rejected_without_pet' => 'Novedades sobre tu oferta de ayuda para una mascota',
            'transfer_confirmed' => 'Entrega confirmada: :pet',
            'transfer_confirmed_without_pet' => 'Se confirmó la entrega de tu mascota',
            'email_verification' => 'Verifica tu correo electrónico - :app',
            'password_reset' => 'Restablece tu contraseña - :app',
        ],
        'placement_question_confirmation' => [
            'title' => 'Un último paso',
            'intro' => 'Hiciste una pregunta sobre :pet.',
            'explain' => 'Tu pregunta ya se envió. Confirma tu correo si quieres recibir un aviso cuando la respondan; solo te escribiremos una vez.',
            'button' => 'Sí, envíenme la respuesta',
            'ignore' => 'Si prefieres no recibir el aviso, ignora este correo. Eliminaremos tu dirección.',
            'public_warning' => 'Recuerda que tu pregunta y la respuesta se mostrarán públicamente, junto con el nombre que indicaste. Tu correo electrónico nunca se muestra.',
        ],
        'placement_question_answered' => [
            'title' => 'Tienes una respuesta',
            'intro' => 'Alguien que cuida a :pet respondió tu pregunta.',
            'your_question' => 'Tu pregunta:',
            'the_answer' => 'La respuesta:',
            'button' => 'Verla en la publicación',
            'one_off' => 'Este es el único correo que enviaremos sobre esta pregunta.',
        ],

        'common' => [
            'hello' => 'Hola, :name:',
            'hello_heading' => 'Hola, :name',
            'hello_simple' => '¡Hola!',
            'hi' => 'Hola, :name:',
            'thanks' => 'Gracias,',
            'team' => 'El equipo de :app',
            'best_regards' => 'Saludos,',
            'view_response' => 'Ver respuesta',
            'view_message' => 'Ver mensaje',
            'view_messages' => 'Ver mensajes',
            'view_request' => 'Ver detalles de la solicitud',
            'view_pet' => 'Abrir perfil de la mascota',
            'browse_requests' => 'Explorar otras solicitudes',
            'verify_email' => 'Verificar correo',
            'reset_password' => 'Restablecer mi contraseña',
            'unsubscribe' => 'cancelar la suscripción',
            'sent_from' => 'Este correo se envió desde :app',
            'notification_preferences_footer_before' => 'Puedes administrar tus notificaciones en la página de',
            'notification_preferences_settings' => 'Configuración',
            'notification_preferences_footer_middle' => 'o, de inmediato,',
            'notification_preferences_footer_after' => 'a todas las notificaciones por correo.',
            'button_trouble' => 'Si tienes problemas al hacer clic en el botón ":action", copia y pega la siguiente URL en tu navegador:',
            'footer_text' => 'Recuerda responder pronto para mantener una buena comunicación con los posibles ayudantes.',
            'your_pet' => 'tu mascota',
            'a_pet' => 'una mascota',
            'the_pet' => 'la mascota',
            'someone' => 'Alguien',
            'a_vaccine' => 'una vacuna',
            'soon' => 'pronto',
            'type' => 'Tipo:',
            'location' => 'Ubicación:',
            'age' => 'Edad:',
            'years_old' => ':count año|:count años',
            'status' => 'Estado:',
        ],
        'verification' => [
            'title' => 'Verifica tu correo electrónico',
            'welcome' => '¡Te damos la bienvenida a :app!',
            'thanks_registering' => '¡Gracias por crear una cuenta en :app! Para terminar y empezar a organizar el cuidado de tu mascota, verifica tu correo electrónico con el botón de abajo.',
            'expire' => 'Por seguridad, este enlace de verificación vence en :minutes minutos.',
            'ignore' => 'Si no creaste una cuenta en :app, puedes ignorar este correo.',
        ],
        'password_reset' => [
            'title' => 'Solicitud para restablecer la contraseña',
            'intro' => 'Recibimos una solicitud para restablecer la contraseña de tu cuenta de :app.',
            'account' => 'Cuenta:',
            'requested_at' => 'Fecha de la solicitud:',
            'click_button' => 'Haz clic en el botón para restablecer tu contraseña:',
            'notice_title' => 'Aviso de seguridad:',
            'notice_expire' => 'Este enlace vence en :minutes minutos',
            'notice_ignore' => 'Si no hiciste esta solicitud, puedes ignorar este correo',
            'notice_safety' => 'Tu contraseña no cambiará a menos que hagas clic en el enlace de arriba',
            'support' => 'Si tienes problemas para acceder a tu cuenta o no pediste restablecer la contraseña, contacta a nuestro equipo de soporte.',
            'sent_from' => 'Este correo se envió desde :app',
            'unsubscribe_notice' => 'Si ya no quieres recibir estos correos, cambia las preferencias de tu cuenta o contacta a soporte.',
        ],
        'helper_response_accepted' => [
            'greeting' => '¡Excelentes noticias, :name!',
            'intro' => '¡Aceptaron tu oferta de ayuda para una mascota! El dueño te eligió para cuidarla.',
            'about_pet' => 'Sobre :name:',
            'request_details' => '✓ Detalles de la solicitud:',
            'start_date' => 'Fecha de inicio:',
            'end_date' => 'Fecha de finalización:',
            'special_notes' => 'Notas especiales:',
            'next_steps' => 'El dueño de la mascota se comunicará pronto contigo para coordinar la entrega. Prepárate para:',
            'checklist_title' => 'Lista de preparación:',
            'checklist_space' => 'Preparar un espacio seguro y cómodo para :pet',
            'checklist_space_without_pet' => 'Preparar un espacio seguro y cómodo para la mascota',
            'checklist_supplies' => 'Reunir lo necesario (comida, arena, juguetes)',
            'checklist_medical' => 'Revisar las instrucciones médicas o de cuidado del dueño',
            'checklist_logistics' => 'Coordinar la entrega y el traslado',
            'checklist_contact' => 'Intercambiar datos de contacto para mantenerse en comunicación',
            'closing' => 'Gracias por abrir tu corazón y tu hogar para ayudar a :pet. ¡Tu generosidad marca la diferencia!',
            'closing_without_pet' => 'Gracias por abrir tu corazón y tu hogar para ayudar a una mascota que lo necesita. ¡Tu generosidad marca la diferencia!',
        ],
        'helper_response_canceled' => [
            'intro' => 'Un ayudante retiró su respuesta a tu solicitud de hogar.',
            'status_active' => 'Tu solicitud de hogar sigue activa',
            'reason' => ':helper decidió retirar su respuesta. Puede deberse a circunstancias personales o a problemas de agenda.',
            'next_steps_title' => '¿Qué sigue?',
            'next_steps_intro' => 'Tu solicitud de hogar sigue abierta y otros ayudantes todavía pueden responder. Puedes:',
            'next_step_review' => 'Revisar las demás respuestas',
            'next_step_wait' => 'Esperar nuevas respuestas de otros ayudantes',
            'next_step_update' => 'Actualizar los detalles de tu solicitud si hace falta',
            'view_request' => 'Ver tu solicitud de hogar',
        ],
        'helper_response_rejected' => [
            'intro' => 'Gracias por tu interés en ayudar a una mascota que busca hogar. Aunque esta vez no eligieron tu respuesta, agradecemos de verdad tu disposición a ayudar.',
            'explanation' => 'Rechazaron tu oferta de ayuda para :pet.',
            'explanation_without_pet' => 'Rechazaron tu oferta de ayuda para una mascota.',
            'encouragement_title' => '¡No te desanimes!',
            'encouragement_text' => 'Tu disposición a ayudar es valiosa y hay muchas mascotas que necesitan personas como tú. Te animamos a:',
            'encouragement_browse' => 'Seguir explorando las solicitudes de hogar disponibles',
            'encouragement_profile' => 'Mantener tu perfil de ayudante actualizado y activo',
            'encouragement_types' => 'Considerar otras formas de ayudar (hogar temporal, adopción, cuidado por unos días)',
            'mission' => 'Toda mascota merece un hogar lleno de cariño, y tu aporte a nuestra comunidad ayuda a hacerlo posible. Gracias por ser parte de nuestra misión de ayudar a los animales que lo necesitan.',
            'stay_connected' => 'Sigue atento a las nuevas solicitudes de hogar que coincidan con tus preferencias. ¡La mascota ideal podría estar a la vuelta de la esquina!',
        ],
        'new_message' => [
            'intro' => 'Recibiste un mensaje nuevo de :sender.',
        ],
        'chat_digest' => [
            'intro' => 'Mensajes sin leer que te esperan: :count.',
            'message_count' => '{1} :count mensaje|[2,*] :count mensajes',
        ],
        'pet_birthday' => [
            'title' => '🎂 ¡Feliz cumpleaños!',
            'intro' => '¡Hoy es un día especial! Es el cumpleaños de :pet (:age).',
            'intro_without_pet' => '¡Hoy es un día especial! Es el cumpleaños de tu mascota (:age).',
            'intro_no_age' => '¡Hoy es un día especial! Es el cumpleaños de :pet.',
            'intro_no_age_without_pet' => '¡Hoy es un día especial! Es el cumpleaños de tu mascota.',
            'celebrate' => '¡No olvides celebrarlo! 🎉',
            'view_profile' => 'Puedes ver el perfil de :pet aquí:',
            'unsubscribe_notice' => 'Si ya no quieres recibir estos recordatorios, puedes administrar tus preferencias aquí:',
        ],
        'placement_ended' => [
            'intro' => 'El cuidado ha terminado.',
            'status_returned' => 'De vuelta con su dueño',
            'explanation' => 'El dueño confirmó la devolución de :pet y el cuidado ha finalizado. ¡Gracias por tu dedicación y cariño durante este tiempo!',
            'explanation_without_pet' => 'El dueño confirmó la devolución de la mascota y el cuidado ha finalizado. ¡Gracias por tu ayuda!',
            'thanks_helping' => '¡Gracias por ayudar!',
            'contribution' => 'Tu aporte marcó la diferencia. Personas como tú hacen más fuerte a nuestra comunidad.',
            'next_steps_intro' => 'Considera ayudar con otras solicitudes de hogar',
            'next_step_profile' => 'Mantén actualizado tu perfil de ayudante',
            'next_step_share' => 'Comparte tu experiencia con otras personas',
            'closing' => '¡Gracias por ser parte de nuestra comunidad de cuidado de mascotas!',
        ],
        'placement_request_response' => [
            'intro' => '¡Buenas noticias! Recibiste una nueva respuesta a tu solicitud de hogar para :pet.',
            'helper_intro' => ':helper respondió a tu solicitud de hogar.',
            'helper_interest' => 'Le interesa ayudar a :pet.',
            'helper_details_title' => 'Datos del ayudante:',
            'helper_available' => 'Disponible para:',
            'helper_foster_adopt' => 'Hogar temporal y adopción',
            'helper_foster' => 'Hogar temporal',
            'helper_adopt' => 'Adopción',
            'helper_experience' => 'Experiencia:',
            'fallback_intro' => 'Alguien respondió a tu solicitud de hogar y quiere ayudar a tu mascota.',
            'closing' => 'Puedes revisar su perfil y responderle desde tu página de solicitudes.',
        ],
        'transfer_confirmed' => [
            'intro' => '¡Buenas noticias! Se confirmó la entrega en persona.',
            'placement_type' => 'Tipo de solicitud:',
            'confirmation' => ':helper confirmó que recibió a :pet.',
            'confirmation_without_pet' => ':helper confirmó que recibió a tu mascota.',
            'complete_title' => '¡Entrega completada!',
            'active_intro' => 'El cuidado ya está en curso. Si necesitas compartir información sobre la rutina de :pet, puedes escribirle al ayudante desde los mensajes de la aplicación.',
            'active_intro_without_pet' => 'El cuidado ya está en curso. Puedes escribirle al ayudante en la aplicación para hablar del cuidado de tu mascota.',
            'closing' => 'Gracias por usar nuestra plataforma para encontrar el mejor cuidado para tu mascota.',
        ],
        'vaccination_reminder' => [
            'title' => 'Recordatorio de vacuna',
            'intro' => 'A :pet le toca la vacuna :vaccine el :date.',
            'short_summary' => 'Hay :count vacunas próximas. Abre la aplicación para ver las fechas.',
            'view_dates' => 'Ver vacunas',
            'view_pets' => 'Ver mis mascotas',
            'intro_without_pet' => 'Te recordamos que a tu mascota le toca :vaccine el :date.',
            'due_soon' => 'Te recordamos que a :pet le toca pronto :vaccine.',
            'due_soon_without_pet' => 'Te recordamos que a tu mascota le toca pronto :vaccine.',
            'notes' => 'Notas:',
            'view_health' => 'Puedes ver los registros de salud de :pet aquí:',
            'view_health_without_pet' => 'Puedes ver los registros de salud de tu mascota aquí:',
            'unsubscribe_notice' => 'Si ya no quieres recibir estos recordatorios, puedes administrar tus preferencias aquí:',
        ],
        'habit_reminder' => [
            'title' => 'Recordatorio de hábito',
            'intro' => 'Te recordamos registrar :habit (:date).',
        ],
    ],

    /*
    |--------------------------------------------------------------------------
    | Email Service Messages
    |--------------------------------------------------------------------------
    */
    'email' => [
        'verification_unavailable' => 'No podemos enviar el correo de verificación en este momento. Inténtalo más tarde.',
        'send_failed' => 'No podemos enviar correos en este momento. Inténtalo más tarde.',
    ],

    'error_events' => [
        'store_failed' => 'No se pudo guardar el informe de error.',
        'context_size' => 'El contexto no puede superar los 16 KB.',
        'context_string_size' => 'Cada texto del contexto no puede superar los 2000 caracteres.',
    ],

    /*
    |--------------------------------------------------------------------------
    | User Profile Messages
    |--------------------------------------------------------------------------
    */
    'profile' => [
        'no_avatar' => 'No hay ningún avatar que eliminar.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Admin Messages
    |--------------------------------------------------------------------------
    */
    'admin' => [
        'cannot_ban_admin' => 'No se puede bloquear a un administrador.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Impersonation Messages
    |--------------------------------------------------------------------------
    */
    'impersonation' => [
        'not_impersonating' => 'No estás suplantando a ningún usuario.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Unsubscribe Messages
    |--------------------------------------------------------------------------
    */
    'unsubscribe' => [
        'invalid_request' => 'Solicitud de cancelación no válida. Es posible que el enlace haya vencido o sea incorrecto.',
        'all_email_success' => 'Ya no recibirás notificaciones por correo.',
        'type_success' => 'Ya no recibirás este tipo de notificación.',
    ],

    /*
    |--------------------------------------------------------------------------
    | Telegram Bot Messages
    |--------------------------------------------------------------------------
    */
    'telegram' => [
        'used_before' => '¿Ya has usado Meo Mai Moi?',
        'existing_account' => 'Usar mi cuenta existente',
        'create_account' => 'Crear una cuenta',
        'welcome_created' => "¡Hola! ¡Qué gusto verte en :app_name! 🐈\n\nTu cuenta está lista. Hay dos formas de usar la aplicación: vuelve a tu navegador o quédate aquí mismo, en Telegram.",
        'welcome_back' => "¡Hola de nuevo, :name! 👋\n\nYa tienes una cuenta. Abre la aplicación en tu navegador o quédate aquí, en Telegram.",
        'open_telegram_button' => 'Seguir en Telegram',
        'open_browser_button' => 'Abrir en el navegador',
        'invalid_login_handshake' => 'Esta solicitud de inicio de sesión del navegador venció. Vuelve a empezar desde la página de inicio de sesión.',
        'confirmation_unavailable' => 'La confirmación por Telegram no está disponible. Prueba con otro método conectado o escríbenos en Configuración → Soporte.',
        'confirm_in_account' => 'Vuelve a la pestaña o miniaplicación de Telegram donde empezaste. Confirma en Configuración → Cuenta.',
        'conflict' => 'Esta cuenta de Telegram entra en conflicto con una conexión existente. Inicia sesión por separado como de costumbre. Tus mascotas siguen en la cuenta original.',
        'disconnected' => 'Se desconectó Telegram. Inicia sesión de otra forma y vuelve a conectarlo en Configuración → Cuenta con un enlace nuevo o vuelve a abrir la Mini App.',
        'last_method' => 'Telegram es tu única forma de iniciar sesión. Añade otro método antes de desconectarlo.',
        'identify_error' => 'No se pudo identificar tu cuenta de Telegram. Inténtalo de nuevo.',
        'invalid_token' => 'Este enlace venció o no es válido. Solicita uno nuevo en Configuración → Cuenta.',
    ],
    'seo' => [
        'questions' => 'Preguntas y respuestas',
        'awaiting_answer' => 'Esperando respuesta',
        'default_description' => 'Una plataforma gratuita para el rescate, la adopción y el cuidado diario de mascotas.',
        'landing' => [
            'title' => 'Meo Mai Moi: rescate, adopción y cuidado diario de mascotas',
            'description' => 'Encuentra hogar para una mascota rescatada, ofrece hogar temporal o cuidados y guarda su historial de salud en un solo lugar. Gratis y sin límites.',
        ],
        'placements' => [
            'title' => 'Mascotas que buscan hogar',
            'description' => 'Publicaciones abiertas de dueños y refugios: adopción, hogar temporal y cuidado de mascotas.',
        ],
        'city' => [
            'title' => 'Mascotas que buscan hogar en :city',
            'title_with_species' => 'Mascotas que buscan hogar en :city (:species)',
            'title_by_type' => [
                'cat' => 'Gatos que buscan hogar en :city',
                'dog' => 'Perros que buscan hogar en :city',
            ],
            'mixed' => 'Mascotas que necesitan ayuda en :city',
            'foster' => 'Mascotas que necesitan acogida temporal en :city',
            'pet_sitting' => 'Mascotas que necesitan cuidador en :city',
            'adoptions' => 'Adopción: :count',
            'fosters' => 'Acogida temporal: :count',
            'sitting' => 'Cuidado de mascotas: :count',
            'description' => 'Solicitudes abiertas en :city — :counts. Consulta el perfil de cada mascota para ver cómo ayudar.',
            'empty' => 'No hay solicitudes abiertas en :city en este momento.',
        ],
        'helpers' => [
            'title' => 'Personas que ofrecen ayuda',
            'description' => 'Hogares temporales, cuidadores y voluntarios cerca de ti dispuestos a recibir a una mascota.',
        ],
        'helper_profile' => [
            'title' => 'Alguien en :location ofrece ayuda',
            'title_without_location' => 'Alguien ofrece ayuda con una mascota',
            'description' => 'Un perfil de ayudante en Meo Mai Moi. Escríbele sobre hogar temporal, cuidados o adopción.',
        ],
        'pet' => [
            'photo_alt' => 'Foto de :name',
            'title' => ':name en Meo Mai Moi',
            'title_with_location' => ':name en :location',
            'description' => 'Conoce a :name en Meo Mai Moi y ofrece tu ayuda.',
        ],
    ],
];
