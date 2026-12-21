using QuestClass.Core.Entities;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.SystemMessages.Shared
{
    /// <summary>The message every signed-in user sees until it expires.</summary>
    /// <param name="Text">Plain text, 1 to 300 characters.</param>
    /// <param name="Level">info or warning.</param>
    /// <param name="ExpiresAt">When it stops being shown (UTC).</param>
    /// <param name="UpdatedAt">When it was published (UTC).</param>
    /// <param name="UpdatedBy">"First Last" of the administrator who published it.</param>
    public sealed record SystemMessageResponse(
        string Text,
        string Level,
        DateTimeOffset ExpiresAt,
        DateTimeOffset UpdatedAt,
        string UpdatedBy);

    public static class SystemMessageMappings
    {
        public static SystemMessageResponse ToResponse(this SystemMessage message, string updatedBy)
        {
            return new SystemMessageResponse(
                message.Text,
                message.Level,
                message.ExpiresAt,
                message.UpdatedAt,
                updatedBy);
        }

        public static SystemMessageResponse ToResponse(this SystemMessageEntry entry)
        {
            return entry.Message.ToResponse(entry.UpdatedByName);
        }
    }
}
