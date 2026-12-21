namespace QuestClass.Core.Common.Time
{
    /// <summary>
    /// The API keeps every time in UTC; files meant for people (CSV exports) show the time in Poland, as the game's
    /// exports do. The zone comes from the system's time zone data (tzdata in the Docker image).
    /// </summary>
    public static class PolishTime
    {
        public static readonly TimeZoneInfo Zone = TimeZoneInfo.FindSystemTimeZoneById("Europe/Warsaw");

        public static DateTimeOffset ToPolishTime(this DateTimeOffset value)
        {
            return TimeZoneInfo.ConvertTime(value, Zone);
        }

        /// <summary>"RRRR-MM-DD" of the day it is in Poland, as export file names use it.</summary>
        public static string Today(TimeProvider timeProvider)
        {
            return timeProvider.GetUtcNow().ToPolishTime().ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture);
        }
    }
}
