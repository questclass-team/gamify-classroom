namespace QuestClass.Core.Entities
{
    /// <summary>
    /// The quiz of a course activity of kind <see cref="ActivityKinds.Quiz"/> (SCRUM-46): its rules and what the
    /// questions add up to. One row per activity, created with it; the closing time is the activity's
    /// <see cref="CourseActivity.DueAt"/>.
    /// </summary>
    public sealed class Quiz
    {
        public const int QuestionsMax = 50;
        public const int TimeLimitMaxMinutes = 300;
        public const int AttemptsMax = 10;

        public required Guid ActivityId { get; init; }

        /// <summary>Attempts start from this time; null = no waiting.</summary>
        public DateTimeOffset? OpensAt { get; set; }

        /// <summary>Minutes for one attempt, 1–<see cref="TimeLimitMaxMinutes"/>; null = no limit.</summary>
        public int? TimeLimitMinutes { get; set; }

        /// <summary>Attempts a student has, 1–<see cref="AttemptsMax"/>.</summary>
        public int AttemptsAllowed { get; set; } = 1;

        /// <summary>One of <see cref="QuizGradings"/>.</summary>
        public string Grading { get; set; } = QuizGradings.Best;

        /// <summary>One of <see cref="QuizReveals"/>.</summary>
        public string Reveal { get; set; } = QuizReveals.Immediately;

        /// <summary>The number of questions; kept here so the course is read without them.</summary>
        public int QuestionCount { get; private set; }

        /// <summary>The sum of the question points; kept here so the course is read without them.</summary>
        public decimal MaxPoints { get; private set; }

        /// <summary>Takes over what the course shows about the questions; call it whenever they are replaced.</summary>
        public void Summarize(IReadOnlyCollection<QuizQuestion> questions)
        {
            QuestionCount = questions.Count;
            MaxPoints = questions.Sum(question => question.Points);
        }
    }

    /// <summary>A question of a quiz. Questions are only replaced as a whole, and never once the quiz has an attempt.</summary>
    public sealed class QuizQuestion
    {
        public const int PromptMaxLength = 2000;
        public const int OptionsMin = 2;
        public const int OptionsMax = 10;
        public const decimal PointsMin = 0.5m;
        public const decimal PointsMax = 100m;

        public Guid Id { get; init; } = Guid.CreateVersion7();

        public required Guid ActivityId { get; init; }

        /// <summary>Order in the quiz, from 0.</summary>
        public required int Position { get; init; }

        /// <summary>One of <see cref="QuestionTypes"/>.</summary>
        public required string Type { get; init; }

        public required string Prompt { get; init; }

        /// <summary>From <see cref="PointsMin"/> to <see cref="PointsMax"/> in steps of 0.5.</summary>
        public required decimal Points { get; init; }

        /// <summary>The answers to choose from, in order; stored as JSON.</summary>
        public List<QuizOption> Options { get; init; } = [];
    }

    /// <summary>An answer to choose from.</summary>
    public sealed class QuizOption
    {
        public const int TextMaxLength = 300;

        public Guid Id { get; init; } = Guid.CreateVersion7();

        public required string Text { get; init; }

        /// <summary>Part of the answer key: never sent to a student before the review.</summary>
        public required bool Correct { get; init; }
    }

    /// <summary>The kinds of questions, as written in the API and the database.</summary>
    public static class QuestionTypes
    {
        /// <summary>Exactly one option is correct.</summary>
        public const string Single = "single";

        /// <summary>One or more options are correct.</summary>
        public const string Multiple = "multiple";

        public static IReadOnlyList<string> All { get; } = [Single, Multiple];
    }

    /// <summary>Which submitted attempt is the student's score.</summary>
    public static class QuizGradings
    {
        public const string Best = "best";
        public const string Last = "last";

        public static IReadOnlyList<string> All { get; } = [Best, Last];
    }

    /// <summary>When a student may see the review of their attempts; the score is always shown.</summary>
    public static class QuizReveals
    {
        public const string Immediately = "immediately";

        /// <summary>Once the quiz has closed; needs a closing time.</summary>
        public const string AfterClose = "afterClose";

        public const string Never = "never";

        public static IReadOnlyList<string> All { get; } = [Immediately, AfterClose, Never];
    }
}
