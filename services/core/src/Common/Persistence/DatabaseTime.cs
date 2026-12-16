namespace QuestClass.Core.Common.Persistence
{
    public static class DatabaseTime
    {
        /// <summary>
        /// The time as PostgreSQL stores it (UTC, whole microseconds), so a response shows exactly what later reads return.
        /// </summary>
        public static DateTimeOffset ToDatabasePrecision(this DateTimeOffset value)
        {
            var utc = value.ToUniversalTime();

            return utc.AddTicks(-(utc.Ticks % TimeSpan.TicksPerMicrosecond));
        }
    }
}
