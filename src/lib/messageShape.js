export function mapServerMessage(row, { nested = false } = {}) {
    if (!row) return null;

    const sender = row.sender_name_override || row.sender || row.authorUsername || "Unknown";

    let replyTo = null;
    if (!nested && row.reply_to_id) {
        replyTo = row.reply_to
            ? mapServerMessage(row.reply_to, { nested: true })
            : { id: row.reply_to_id, unavailable: true };
    }

    return {
        id: row.id,
        createdAt: row.created_at ?? row.createdAt ?? null,
        editedAt: row.edited_at ?? row.editedAt ?? null,
        deletedAt: row.deleted_at ?? null,
        userId: row.sender_id ?? row.user_id ?? row.authorActorId ?? null,
        sender,
        senderDisplayName: row.sender_name_override || row.sender_display_name || row.authorDisplayName || sender,
        senderAvatarUrl: row.sender_avatar_url_override || row.sender_avatar_url || null,
        senderGlobalRoles: row.sender_global_roles ?? [],
        senderIsApp: !!(row.sender_is_bot || row.authorIsApp),
        webhookId: row.webhook_id ?? null,
        content: row.deleted_at ? "" : (row.content ?? ""),
        encrypted: row.encrypted ?? null,
        replyTo,
        attachments: nested ? [] : (row.attachments ?? []),
        reactions: nested ? [] : (row.reactions ?? []),
    };
}
