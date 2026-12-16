using QuestClass.Core.Common.Results;

namespace QuestClass.Core.Features.Quizzes.Shared
{
    /// <summary>
    /// Errors of taking and editing quizzes. A quiz the caller cannot see (another kind of activity, hidden from a
    /// student, another group's) is <c>Courses.ActivityNotFound</c>, like in the course.
    /// </summary>
    public static class QuizErrors
    {
        public static Error NoQuestions()
        {
            return Error.Conflict("Quiz.NoQuestions", "The quiz has no questions yet.");
        }

        public static Error NotOpen()
        {
            return Error.Conflict("Quiz.NotOpen", "The quiz is not open yet.");
        }

        public static Error Closed()
        {
            return Error.Conflict("Quiz.Closed", "The quiz is closed.");
        }

        public static Error NoAttemptsLeft()
        {
            return Error.Conflict("Quiz.NoAttemptsLeft", "No attempts are left.");
        }

        public static Error HasAttempts()
        {
            return Error.Conflict("Quiz.HasAttempts", "The questions cannot change once the quiz has an attempt.");
        }

        public static Error AttemptFinished()
        {
            return Error.Conflict("Quiz.AttemptFinished", "The attempt has already ended.");
        }

        public static Error AttemptRunning()
        {
            return Error.Conflict("Quiz.AttemptRunning", "The attempt has not been submitted yet.");
        }

        public static Error ReviewNotAvailable()
        {
            return Error.Forbidden("Quiz.ReviewNotAvailable", "The answers of this quiz are not shown now.");
        }

        public static Error AttemptNotFound()
        {
            return Error.NotFound("Quiz.AttemptNotFound", "There is no such attempt at this quiz.");
        }
    }
}
