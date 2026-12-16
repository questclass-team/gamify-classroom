using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Quizzes.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Quizzes.GetQuizResults
{
    /// <summary>The teacher's list of the group's attempts and scores.</summary>
    public sealed class GetQuizResultsHandler
    {
        private readonly QuizAccess _quizAccess;
        private readonly IQuizRepository _quizRepository;
        private readonly IGroupRepository _groupRepository;

        public GetQuizResultsHandler(
            QuizAccess quizAccess,
            IQuizRepository quizRepository,
            IGroupRepository groupRepository)
        {
            _quizAccess = quizAccess;
            _quizRepository = quizRepository;
            _groupRepository = groupRepository;
        }

        public async Task<Result<QuizResultsResponse>> HandleAsync(
            Guid groupId,
            Guid teacherId,
            Guid activityId,
            CancellationToken cancellationToken = default)
        {
            var target = await _quizAccess.ForOwnerAsync(groupId, teacherId, activityId, cancellationToken);

            if (target.IsFailure)
            {
                return Result<QuizResultsResponse>.Failure(target.Error);
            }

            // Attempts of students who have left the group stay stored but are not listed.
            var quiz = target.Value.Activity.Quiz!;
            var students = await _groupRepository.GetStudentsAsync(groupId, cancellationToken);
            var attempts = (await _quizRepository.GetAttemptsAsync(activityId, cancellationToken))
                .ToLookup(attempt => attempt.StudentId);

            return Result<QuizResultsResponse>.Success(new QuizResultsResponse(
                quiz.MaxPoints,
                quiz.Grading,
                students
                    .Select(item => new QuizStudentResultResponse(
                        item.Student.Id,
                        item.Student.DisplayName,
                        QuizScoring.Score(quiz.Grading, attempts[item.Student.Id]),
                        attempts[item.Student.Id].Select(attempt => attempt.ToSummary()).ToList()))
                    .ToList()));
        }
    }
}
