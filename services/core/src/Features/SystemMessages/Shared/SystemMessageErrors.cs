using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Features.SystemMessages.Shared
{
    public static class SystemMessageErrors
    {
        public static Error ExpiresInThePast()
        {
            return Error.InvalidField("ExpiresAt", "ExpiresAt must be in the future.");
        }

        public static Error ExpiresTooLate()
        {
            return Error.InvalidField(
                "ExpiresAt",
                $"ExpiresAt must be at most {SystemMessage.MaxLifetime.TotalDays:0} days from now.");
        }
    }
}
