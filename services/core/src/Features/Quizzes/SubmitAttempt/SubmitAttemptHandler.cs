using QuestClass.Core.Common.Persistence;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Features.Quizzes.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Quizzes.SubmitAttempt
{
    /// <summary>Ends a student's attempt, grades it and sends what their score has gained to Game.</summary>
    public sealed class SubmitAttemptHandler
    {
        private readonly QuizAccess _quizAccess;
        private readonly IQuizRepository _quizRepository;
        private readonly QuizAttemptCloser _attemptCloser;
        private readonly QuizRewards _quizRewards;
        private readonly TimeProvider _timeProvider;

        public SubmitAttemptHandler(
            QuizAccess quizAccess,
            IQuizRepository quizRepository,
            QuizAttemptCloser attemptCloser,
            QuizRewards quizRewards,
            TimeProvider timeProvider)
        {
            _quizAccess = quizAccess;
            _quizRepository = quizRepository;
            _attemptCloser = attemptCloser;
            _quizRewards = quizRewards;
            _timeProvider = timeProvider;
        }

        /// <remarks><see cref="QuizAnswersValidator"/> has already checked that there are answers.</remarks>
        public async Task<Result<MyQuizResponse>> HandleAsync(
            Guid studentId,
            Guid activityId,
            Guid attemptId,
            QuizAnswersRequest request,
            CancellationToken cancellationToken = default)
        {
            var target = await _quizAccess.ForTakingAsync(studentId, activityId, cancellationToken);

            if (target.IsFailure)
            {
                return Result<MyQuizResponse>.Failure(target.Error);
            }

            var submitted = await _quizRepository.ChangeAsync(
                activityId,
                activity => SubmitAsync(activity, studentId, attemptId, request, cancellationToken),
                cancellationToken);

            if (submitted.IsFailure)
            {
                return Result<MyQuizResponse>.Failure(submitted.Error);
            }

            var (response, reward) = submitted.Value;

            // The grade is saved. Points Game does not confirm now are sent again by QuizSweep.
            await _quizRewards.SendAsync(target.Value.Group.Id, reward, cancellationToken);

            return Result<MyQuizResponse>.Success(response);
        }

        private async Task<Result<(MyQuizResponse Response, QuizReward? Reward)>> SubmitAsync(
            CourseActivity? activity,
            Guid studentId,
            Guid attemptId,
            QuizAnswersRequest request,
            CancellationToken cancellationToken)
        {
            if (activity is null)
            {
                return Failure(CourseErrors.ActivityNotFound());
            }

            var now = _timeProvider.GetUtcNow().ToDatabasePrecision();
            var attempts = await _quizRepository.GetAttemptsOfStudentAsync(studentId, [activity.Id], cancellationToken);
            var attempt = attempts.SingleOrDefault(candidate => candidate.Id == attemptId);

            if (attempt is null)
            {
                return Failure(QuizErrors.AttemptNotFound());
            }

            if (!attempt.IsRunning)
            {
                return Failure(QuizErrors.AttemptFinished());
            }

            var questions = await _quizRepository.GetQuestionsAsync(activity.Id, cancellationToken);
            var answers = QuizAnswers.Read(questions, request.Answers!);

            if (answers.IsFailure)
            {
                return Failure(answers.Error);
            }

            attempt.Answers = answers.Value;

            var reward = await _attemptCloser.FinishAsync(
                activity,
                attempts,
                attempt,
                submittedAt: now,
                timedOut: QuizRules.IsPastDeadline(attempt, now),
                cancellationToken);

            return Result<(MyQuizResponse, QuizReward?)>.Success((activity.ToMyQuiz(attempts, now), reward));
        }

        private static Result<(MyQuizResponse Response, QuizReward? Reward)> Failure(Error error)
        {
            return Result<(MyQuizResponse, QuizReward?)>.Failure(error);
        }
    }
}
