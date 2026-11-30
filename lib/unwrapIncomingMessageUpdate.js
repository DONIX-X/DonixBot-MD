function unwrapIncomingMessageUpdate(update) {
    const originalMessage = update?.messages?.[0];
    if (!originalMessage?.message || Object.keys(originalMessage.message)[0] !== 'ephemeralMessage') {
        return { update, originalMessage };
    }

    const normalizedMessage = {
        ...originalMessage,
        message: originalMessage.message.ephemeralMessage.message
    };

    return {
        originalMessage,
        update: {
            ...update,
            messages: update.messages.map(message =>
                message === originalMessage ? normalizedMessage : message
            )
        }
    };
}

module.exports = unwrapIncomingMessageUpdate;
