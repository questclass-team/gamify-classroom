namespace QuestClass.Core.Entities
{
    /// <summary>
    /// A student's attempt at a quiz (SCRUM-46). It runs until the student submits it or the server closes it after its
    /// deadline; then it is graded and no longer changes. A student has at most one running attempt per quiz.
    /// </summary>
    public sealed class QuizAttempt
    {
        public Guid Id { get; init; } = Guid.CreateVersion7();

        public required Guid ActivityId { get; init; }

        public required Guid StudentId { get; init; }

        /// <summary>1-based among the student's attempts at this quiz.</summary>
        public required int Number { get; init; }

        public required DateTimeOffset StartedAt { get; init; }

        /// <summary>Decided at the start (the time limit and the closing time of that moment); null = no deadline.</summary>
        public DateTimeOffset? Deadline { get; init; }

        /// <summary>Null while it runs.</summary>
        public DateTimeOffset? SubmittedAt { get; set; }

        /// <summary>Graded by the server, two decimals; null while it runs.</summary>
        public decimal? Points { get; set; }

        /// <summary>It ended because its time ran out: closed by the server, or submitted after the deadline.</summary>
        public bool TimedOut { get; set; }

        /// <summary>The answers saved last, one item per answered question; stored as JSON.</summary>
        public List<QuizAnswer> Answers { get; set; } = [];

        public bool IsRunning => SubmittedAt is null;
    }

    /// <summary>The options a student picked in one question.</summary>
    public sealed class QuizAnswer
    {
        public required Guid QuestionId { get; init; }

        public List<Guid> OptionIds { get; init; } = [];
    }

    /// <summary>
    /// What a student has got in Game for a quiz. The row exists once their score is worth a whole point.
    /// </summary>
    public sealed class QuizReward
    {
        public required Guid ActivityId { get; init; }

        public required Guid StudentId { get; init; }

        /// <summary>Points Game has confirmed. Only a score above them sends more; nothing is taken back.</summary>
        public int RewardedPoints { get; set; }

        /// <summary>
        /// The reward saved with the grade until Game confirms it; null when nothing waits. It is repeated unchanged,
        /// because Game may have recorded it already.
        /// </summary>
        public PendingReward? PendingReward { get; set; }
    }
}
