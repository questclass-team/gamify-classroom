using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Quizzes.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Quizzes.GetMyAttempt
{
    /// <summary>A student's review of their own ended attempt, once the quiz reveals the answers.</summary>
    public sealed class GetMyAttemptHandler
    {
        private readonly QuizAccess _quizAccess;
        private readonly IQuizRepository _quizRepository;
        private readonly ICourseRepository _courseRepository;
        private readonly TimeProvider _timeProvider;

        public GetMyAttemptHandler(
            QuizAccess quizAccess,
            IQuizRepository quizRepository,
            ICourseRepository courseRepository,
            TimeProvider timeProvider)
        {
            _quizAccess = quizAccess;
            _quizRepository = quizRepository;
            _courseRepository = courseRepository;
            _timeProvider = timeProvider;
        }

        public async Task<Result<QuizAttemptReviewResponse>> HandleAsync(
            Guid studentId,
            Guid activityId,
            Guid attemptId,
            CancellationToken cancellationToken = default)
        {
            var target = await _quizAccess.ForMemberAsync(studentId, activityId, cancellationToken);

            if (target.IsFailure)
            {
                return Result<QuizAttemptReviewResponse>.Failure(target.Error);
            }

            var activity = target.Value.Activity;
            var attempt = await _quizRepository.GetAttemptAsync(activityId, attemptId, cancellationToken);

            if (attempt is null || attempt.StudentId != studentId)
            {
                return Result<QuizAttemptReviewResponse>.Failure(QuizErrors.AttemptNotFound());
            }

            if (attempt.IsRunning)
            {
                return Result<QuizAttemptReviewResponse>.Failure(QuizErrors.AttemptRunning());
            }

            if (!QuizRules.ReviewOf(activity, _timeProvider.GetUtcNow()).Available)
            {
                return Result<QuizAttemptReviewResponse>.Failure(QuizErrors.ReviewNotAvailable());
            }

            var questions = await _quizRepository.GetQuestionsAsync(activityId, cancellationToken);
            var studentName = await _courseRepository.GetDisplayNameAsync(studentId, cancellationToken);

            return Result<QuizAttemptReviewResponse>.Success(attempt.ToReview(activity, questions, studentName));
        }
    }
}
