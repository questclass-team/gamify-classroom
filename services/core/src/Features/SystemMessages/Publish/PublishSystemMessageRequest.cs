namespace QuestClass.Core.Features.SystemMessages.Publish
{
    /// <summary>The message to show; it replaces the current one.</summary>
    /// <param name="Text">Plain text, 1 to 300 characters after trimming.</param>
    /// <param name="Level">info or warning.</param>
    /// <param name="ExpiresAt">When it stops being shown (ISO 8601): in the future, at most 30 days from now.</param>
    public sealed record PublishSystemMessageRequest(string? Text, string? Level, DateTimeOffset? ExpiresAt);
}
