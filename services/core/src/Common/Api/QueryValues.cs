using System.Globalization;

namespace QuestClass.Core.Common.Api
{
    /// <summary>
    /// Reads query string values that endpoints take as text, so a wrong one is a 400 keyed by the parameter's name
    /// (errors.Page) instead of a model binding error.
    /// </summary>
    public static class QueryValues
    {
        /// <summary>A whole number from <paramref name="min"/> to <paramref name="max"/>; no value gives the default.</summary>
        public static bool TryParseNumber(string? value, int defaultValue, int min, int max, out int number)
        {
            if (string.IsNullOrWhiteSpace(value))
            {
                number = defaultValue;
                return true;
            }

            return int.TryParse(value.Trim(), NumberStyles.None, CultureInfo.InvariantCulture, out number)
                && number >= min
                && number <= max;
        }

        /// <summary>
        /// An ISO 8601 time in UTC; no value is null. A time without an offset is read as UTC, so "2026-12-01" is
        /// midnight UTC.
        /// </summary>
        public static bool TryParseTime(string? value, out DateTimeOffset? time)
        {
            time = null;

            if (string.IsNullOrWhiteSpace(value))
            {
                return true;
            }

            if (!DateTimeOffset.TryParse(
                    value.Trim(),
                    CultureInfo.InvariantCulture,
                    DateTimeStyles.AssumeUniversal,
                    out var parsed))
            {
                return false;
            }

            time = parsed.ToUniversalTime();
            return true;
        }
    }
}
