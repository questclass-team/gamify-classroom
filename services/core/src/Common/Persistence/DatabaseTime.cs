namespace QuestClass.Core.Common.Persistence
{
    public static class DatabaseTime
    {
        /// <summary>
        /// The time as PostgreSQL stores it (whole microseconds), so a response shows exactly what later reads return.
        /// </summary>
        public static DateTimeOffset ToDatabasePrecision(this DateTimeOffset value)
        {
            return value.AddTicks(-(value.Ticks % TimeSpan.TicksPerMicrosecond));
        }
    }
}
