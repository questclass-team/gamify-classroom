using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;
using QuestClass.Core.Features.Quizzes.Shared;

namespace QuestClass.Core.Features.Quizzes.GetQuizAttempt
{
    [Route("api/core/groups/{groupId:guid}/course/activities/{activityId:guid}/quiz/attempts/{attemptId:guid}")]
    [Tags("Quizzes")]
    public sealed class GetQuizAttemptEndpoint : ApiControllerBase
    {
        /// <summary>
        /// A student's ended attempt with their answers, the correct ones and the points of each question (the group's
        /// teacher only; also for an archived group).
        /// </summary>
        /// <response code="200">The attempt with its answers.</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not a teacher.</response>
        /// <response code="404">The group is not the caller's, or there is no such quiz or attempt.</response>
        /// <response code="409">The attempt is still running (<c>Quiz.AttemptRunning</c>).</response>
        [HttpGet]
        [Authorize(Policy = AuthPolicies.Teacher)]
        [ProducesResponseType(typeof(QuizAttemptReviewResponse), StatusCodes.Status200OK)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
        public async Task<ActionResult<QuizAttemptReviewResponse>> Handle(
            Guid groupId,
            Guid activityId,
            Guid attemptId,
            [FromServices] GetQuizAttemptHandler handler,
            CancellationToken cancellationToken)
        {
            var teacherId = User.GetUserId();

            if (teacherId is null)
            {
                return HandleFailure(Result.Failure(AuthErrors.SessionUserNotFound()));
            }

            var result = await handler.HandleAsync(groupId, teacherId.Value, activityId, attemptId, cancellationToken);

            return result.IsFailure ? HandleFailure(result) : Ok(result.Value);
        }
    }
}
