using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Quizzes.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Quizzes.GetQuizSetup
{
    /// <summary>A quiz as its teacher edits it.</summary>
    public sealed class GetQuizSetupHandler
    {
        private readonly QuizAccess _quizAccess;
        private readonly IQuizRepository _quizRepository;

        public GetQuizSetupHandler(QuizAccess quizAccess, IQuizRepository quizRepository)
        {
            _quizAccess = quizAccess;
            _quizRepository = quizRepository;
        }

        public async Task<Result<QuizSetupResponse>> HandleAsync(
            Guid groupId,
            Guid teacherId,
            Guid activityId,
            CancellationToken cancellationToken = default)
        {
            var target = await _quizAccess.ForOwnerAsync(groupId, teacherId, activityId, cancellationToken);

            if (target.IsFailure)
            {
                return Result<QuizSetupResponse>.Failure(target.Error);
            }

            var questions = await _quizRepository.GetQuestionsAsync(activityId, cancellationToken);
            var attemptCount = await _quizRepository.CountAttemptsAsync(activityId, cancellationToken);

            return Result<QuizSetupResponse>.Success(target.Value.Activity.ToSetup(questions, attemptCount));
        }
    }
}
