using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Features.Quizzes.Shared
{
    /// <summary>The time rules of a quiz: when an attempt may start, when it ends and when its review opens.</summary>
    public static class QuizRules
    {
        /// <summary>
        /// How late after its deadline an attempt is still taken from the student (the network, a slow clock). Later the
        /// server has closed it with the answers saved so far.
        /// </summary>
        public static readonly TimeSpan SubmitGrace = TimeSpan.FromSeconds(30);

        /// <summary>
        /// Why a new attempt cannot start, or null when it can: the quiz has questions, it is open (from its opening
        /// until just before its closing time) and the student has an attempt left.
        /// </summary>
        public static Error? CannotStart(CourseActivity activity, int attemptsUsed, DateTimeOffset now)
        {
            var quiz = activity.Quiz!;

            if (quiz.QuestionCount == 0)
            {
                return QuizErrors.NoQuestions();
            }

            if (now < quiz.OpensAt)
            {
                return QuizErrors.NotOpen();
            }

            if (now >= activity.DueAt)
            {
                return QuizErrors.Closed();
            }

            return attemptsUsed >= quiz.AttemptsAllowed ? QuizErrors.NoAttemptsLeft() : null;
        }

        /// <summary>
        /// When an attempt started now ends: after the time limit or when the quiz closes, whichever comes first; null
        /// with neither.
        /// </summary>
        public static DateTimeOffset? DeadlineOf(CourseActivity activity, DateTimeOffset startedAt)
        {
            var limit = activity.Quiz!.TimeLimitMinutes is { } minutes ? startedAt.AddMinutes(minutes) : (DateTimeOffset?)null;

            return limit is null || activity.DueAt < limit ? activity.DueAt : limit;
        }

        /// <summary>The deadline has passed, though a submit may still be within <see cref="SubmitGrace"/>.</summary>
        public static bool IsPastDeadline(QuizAttempt attempt, DateTimeOffset now)
        {
            return now > attempt.Deadline;
        }

        /// <summary>Whether a student may review their submitted attempts now, and from when if that is known.</summary>
        public static QuizReviewState ReviewOf(CourseActivity activity, DateTimeOffset now)
        {
            return activity.Quiz!.Reveal switch
            {
                QuizReveals.Immediately => new QuizReviewState(Available: true, From: null),
                QuizReveals.AfterClose when activity.DueAt is { } closesAt => now >= closesAt
                    ? new QuizReviewState(Available: true, From: null)
                    : new QuizReviewState(Available: false, From: closesAt),
                _ => new QuizReviewState(Available: false, From: null)
            };
        }
    }

    /// <param name="Available">The review is open now.</param>
    /// <param name="From">When it opens, if it is not open yet but will be.</param>
    public sealed record QuizReviewState(bool Available, DateTimeOffset? From);
}
