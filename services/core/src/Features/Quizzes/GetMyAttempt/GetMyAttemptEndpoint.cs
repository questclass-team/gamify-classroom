using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;
using QuestClass.Core.Features.Quizzes.Shared;

namespace QuestClass.Core.Features.Quizzes.GetMyAttempt
{
    [Route("api/core/me/quizzes/{activityId:guid}/attempts/{attemptId:guid}")]
    [Tags("Quizzes")]
    public sealed class GetMyAttemptEndpoint : ApiControllerBase
    {
        /// <summary>
        /// The caller's own ended attempt with their answers, the correct ones and the points of each question (a
        /// student only; also in an archived group), when the quiz's <c>reveal</c> setting shows them.
        /// </summary>
        /// <response code="200">The attempt with its answers.</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">
        /// The caller is not a student, or the answers are not shown now (<c>Quiz.ReviewNotAvailable</c>).
        /// </response>
        /// <response code="404">There is no such quiz in the caller's groups, or the attempt is not the caller's.</response>
        /// <response code="409">The attempt is still running (<c>Quiz.AttemptRunning</c>).</response>
        [HttpGet]
        [Authorize(Policy = AuthPolicies.Student)]
        [ProducesResponseType(typeof(QuizAttemptReviewResponse), StatusCodes.Status200OK)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
        public async Task<ActionResult<QuizAttemptReviewResponse>> Handle(
            Guid activityId,
            Guid attemptId,
            [FromServices] GetMyAttemptHandler handler,
            CancellationToken cancellationToken)
        {
            var studentId = User.GetUserId();

            if (studentId is null)
            {
                return HandleFailure(Result.Failure(AuthErrors.SessionUserNotFound()));
            }

            var result = await handler.HandleAsync(studentId.Value, activityId, attemptId, cancellationToken);

            return result.IsFailure ? HandleFailure(result) : Ok(result.Value);
        }
    }
}
