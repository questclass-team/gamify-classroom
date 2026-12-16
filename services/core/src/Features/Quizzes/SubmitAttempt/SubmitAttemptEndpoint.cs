using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;
using QuestClass.Core.Features.Quizzes.Shared;

namespace QuestClass.Core.Features.Quizzes.SubmitAttempt
{
    [Route("api/core/me/quizzes/{activityId:guid}/attempts/{attemptId:guid}/submit")]
    [Tags("Quizzes")]
    public sealed class SubmitAttemptEndpoint : ApiControllerBase
    {
        /// <summary>
        /// Submits the caller's running attempt with these answers and grades it (a student in the group). It is taken
        /// up to 30 seconds after the deadline. When the score, rounded to whole points, has grown, the difference goes
        /// to Game as a reward "Test: title".
        /// </summary>
        /// <response code="200">The caller's attempts and score after grading.</response>
        /// <response code="400">Answers missing, or not to this quiz's questions (<c>errors.Answers</c>).</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not a student.</response>
        /// <response code="404">There is no such quiz in the caller's groups, or the attempt is not the caller's.</response>
        /// <response code="409">The attempt has ended (<c>Quiz.AttemptFinished</c>), or the group is archived.</response>
        [HttpPost]
        [Authorize(Policy = AuthPolicies.Student)]
        [ProducesResponseType(typeof(MyQuizResponse), StatusCodes.Status200OK)]
        [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
        public async Task<ActionResult<MyQuizResponse>> Handle(
            Guid activityId,
            Guid attemptId,
            QuizAnswersRequest request,
            [FromServices] SubmitAttemptHandler handler,
            CancellationToken cancellationToken)
        {
            var studentId = User.GetUserId();

            if (studentId is null)
            {
                return HandleFailure(Result.Failure(AuthErrors.SessionUserNotFound()));
            }

            var result = await handler.HandleAsync(studentId.Value, activityId, attemptId, request, cancellationToken);

            return result.IsFailure ? HandleFailure(result) : Ok(result.Value);
        }
    }
}
