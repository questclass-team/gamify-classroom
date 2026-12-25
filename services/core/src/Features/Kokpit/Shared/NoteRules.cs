using System.Globalization;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Features.Kokpit.Shared
{
    /// <summary>The rules of a note shared by creating and changing one.</summary>
    public static class NoteRules
    {
        public const string DateFormat = "yyyy-MM-dd";
        public const string TimeFormat = "HH:mm";

        public const string DateMessage = "The date must be a day written as YYYY-MM-DD.";
        public const string TimeMessage = "The time must be written as HH:MM.";

        public static string ColorMessage { get; } = $"The color must be one of {string.Join(", ", NoteColors.All)}.";

        /// <summary>No value is null.</summary>
        public static bool TryParseDate(string? value, out DateOnly? date)
        {
            date = null;

            if (string.IsNullOrWhiteSpace(value))
            {
                return true;
            }

            if (!DateOnly.TryParseExact(value.Trim(), DateFormat, CultureInfo.InvariantCulture, DateTimeStyles.None, out var parsed))
            {
                return false;
            }

            date = parsed;
            return true;
        }

        /// <summary>No value is null.</summary>
        public static bool TryParseTime(string? value, out TimeOnly? time)
        {
            time = null;

            if (string.IsNullOrWhiteSpace(value))
            {
                return true;
            }

            if (!TimeOnly.TryParseExact(value.Trim(), TimeFormat, CultureInfo.InvariantCulture, DateTimeStyles.None, out var parsed))
            {
                return false;
            }

            time = parsed;
            return true;
        }

        /// <summary>A value that <see cref="TryParseDate"/> has already accepted in the validator.</summary>
        public static DateOnly? ParseDate(string? value)
        {
            return TryParseDate(value, out var date)
                ? date
                : throw new InvalidOperationException("The request must be validated before it is handled.");
        }

        /// <summary>A value that <see cref="TryParseTime"/> has already accepted in the validator.</summary>
        public static TimeOnly? ParseTime(string? value)
        {
            return TryParseTime(value, out var time)
                ? time
                : throw new InvalidOperationException("The request must be validated before it is handled.");
        }

        /// <summary>A time alone does not say when; null when they fit together.</summary>
        public static Error? CheckTime(DateOnly? date, TimeOnly? time)
        {
            return time is not null && date is null
                ? Error.InvalidField("Date", "A time needs a date.")
                : null;
        }
    }
}
