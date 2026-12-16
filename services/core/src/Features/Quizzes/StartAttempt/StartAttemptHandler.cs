using QuestClass.Core.Common.Persistence;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Features.Quizzes.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Quizzes.StartAttempt
{
    /// <summary>Starts a student's attempt, or gives back the one that is running.</summary>
    public sealed class StartAttemptHandler
    {
        private readonly QuizAccess _quizAccess;
        private readonly IQuizRepository _quizRepository;
        private readonly QuizAttemptCloser _attemptCloser;
        private readonly TimeProvider _timeProvider;

        public StartAttemptHandler(
            QuizAccess quizAccess,
            IQuizRepository quizRepository,
            QuizAttemptCloser attemptCloser,
            TimeProvider timeProvider)
        {
            _quizAccess = quizAccess;
            _quizRepository = quizRepository;
            _attemptCloser = attemptCloser;
            _timeProvider = timeProvider;
        }

        public async Task<Result<StartedAttempt>> HandleAsync(
            Guid studentId,
            Guid activityId,
            CancellationToken cancellationToken = default)
        {
            var target = await _quizAccess.ForTakingAsync(studentId, activityId, cancellationToken);

            if (target.IsFailure)
            {
                return Result<StartedAttempt>.Failure(target.Error);
            }

            return await _quizRepository.ChangeAsync(
                activityId,
                activity => StartAsync(activity, studentId, cancellationToken),
                cancellationToken);
        }

        private async Task<Result<StartedAttempt>> StartAsync(
            CourseActivity? activity,
            Guid studentId,
            CancellationToken cancellationToken)
        {
            if (activity is null)
            {
                return Result<StartedAttempt>.Failure(CourseErrors.ActivityNotFound());
            }

            var now = _timeProvider.GetUtcNow().ToDatabasePrecision();
            var attempts = await _quizRepository.GetAttemptsOfStudentAsync(studentId, [activity.Id], cancellationToken);
            var running = attempts.SingleOrDefault(attempt => attempt.IsRunning);
            var isNew = running is null || QuizRules.IsPastDeadline(running, now);

            if (isNew)
            {
                if (QuizRules.CannotStart(activity, attempts.Count, now) is { } reason)
                {
                    return Result<StartedAttempt>.Failure(reason);
                }

                if (running is not null)
                {
                    // Its time is up and the student moves on instead of submitting it within the grace.
                    await _attemptCloser.FinishAsync(
                        activity,
                        attempts,
                        running,
                        running.Deadline!.Value,
                        timedOut: true,
                        cancellationToken);
                }

                running = new QuizAttempt
                {
                    ActivityId = activity.Id,
                    StudentId = studentId,
                    Number = attempts.Count + 1,
                    StartedAt = now,
                    Deadline = QuizRules.DeadlineOf(activity, now)
                };
                await _quizRepository.AddAttemptAsync(running, cancellationToken);
            }

            var questions = await _quizRepository.GetQuestionsAsync(activity.Id, cancellationToken);

            return Result<StartedAttempt>.Success(new StartedAttempt(ToSheet(running!, questions), isNew));
        }

        private static QuizAttemptSheetResponse ToSheet(QuizAttempt attempt, IEnumerable<QuizQuestion> questions)
        {
            return new QuizAttemptSheetResponse(
                attempt.ToSummary(),
                questions
                    .Select(question => new QuizSheetQuestionResponse(
                        question.Id,
                        question.Type,
                        question.Prompt,
                        question.Points,
                        question.Options.Select(option => new QuizSheetOptionResponse(option.Id, option.Text)).ToList()))
                    .ToList(),
                attempt.Answers.ToDictionary(
                    answer => answer.QuestionId,
                    answer => (IReadOnlyList<Guid>)answer.OptionIds));
        }
    }

    /// <param name="Sheet">The running attempt.</param>
    /// <param name="IsNew">It has just started; false when it was already running.</param>
    public sealed record StartedAttempt(QuizAttemptSheetResponse Sheet, bool IsNew);
}
