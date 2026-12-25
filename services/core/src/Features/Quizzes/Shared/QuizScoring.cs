using QuestClass.Core.Entities;

namespace QuestClass.Core.Features.Quizzes.Shared
{
    /// <summary>How quizzes are graded: points of a question, of an attempt, and the attempt that counts.</summary>
    public static class QuizScoring
    {
        /// <summary>
        /// Points for one question. Single choice: all of them for the correct option, else 0. Multiple choice: the
        /// points times (correct picked − wrong picked) / correct options, never below 0, so a wrong pick cancels a
        /// right one. Two decimals; unknown option ids and repeats are ignored.
        /// </summary>
        public static decimal QuestionPoints(QuizQuestion question, IReadOnlyCollection<Guid> selected)
        {
            var picked = question.Options.Where(option => selected.Contains(option.Id)).ToList();

            if (question.Type == QuestionTypes.Single)
            {
                return picked is [{ Correct: true }] ? question.Points : 0;
            }

            var correct = question.Options.Count(option => option.Correct);
            var right = picked.Count(option => option.Correct);
            var wrong = picked.Count - right;

            return correct == 0 || right <= wrong ? 0 : Round(question.Points * (right - wrong) / correct);
        }

        /// <summary>The sum of the question points.</summary>
        public static decimal AttemptPoints(IEnumerable<QuizQuestion> questions, IEnumerable<QuizAnswer> answers)
        {
            var selected = answers.ToDictionary(answer => answer.QuestionId, answer => answer.OptionIds);

            return questions.Sum(question => QuestionPoints(question, selected.GetValueOrDefault(question.Id) ?? []));
        }

        /// <summary>
        /// The submitted attempt that counts: the last one, or the best one (the earliest among equals); null before the
        /// first one.
        /// </summary>
        public static QuizAttempt? CountedAttempt(string grading, IEnumerable<QuizAttempt> attempts)
        {
            var submitted = attempts.Where(attempt => !attempt.IsRunning).OrderBy(attempt => attempt.Number);

            return grading == QuizGradings.Last
                ? submitted.LastOrDefault()
                : submitted.MaxBy(attempt => attempt.Points);
        }

        /// <summary>
        /// A student's score: the points of their best or last submitted attempt; null before the first one.
        /// </summary>
        public static decimal? Score(string grading, IEnumerable<QuizAttempt> attempts)
        {
            return CountedAttempt(grading, attempts)?.Points;
        }

        /// <summary>The score in Game's whole points; a half rounds up.</summary>
        public static int WholePoints(decimal? score)
        {
            return (int)Math.Round(score ?? 0, MidpointRounding.AwayFromZero);
        }

        private static decimal Round(decimal points)
        {
            return Math.Round(points, 2, MidpointRounding.AwayFromZero);
        }
    }
}
