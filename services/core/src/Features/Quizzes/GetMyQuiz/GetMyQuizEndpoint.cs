using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;
using QuestClass.Core.Features.Quizzes.Shared;

namespace QuestClass.Core.Features.Quizzes.GetMyQuiz
{
    [Route("api/core/me/quizzes/{activityId:guid}")]
    [Tags("Quizzes")]
    public sealed class GetMyQuizEndpoint : ApiControllerBase
    {
        /// <summary>
        /// The caller's own attempts at a quiz of their group and their score, without the questions (a student only;
        /// also in an archived group).
        /// </summary>
        /// <response code="200">The caller's attempts and score.</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not a student.</response>
        /// <response code="404">There is no such quiz in the caller's groups (a hidden one too).</response>
        [HttpGet]
        [Authorize(Policy = AuthPolicies.Student)]
        [ProducesResponseType(typeof(MyQuizResponse), StatusCodes.Status200OK)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        public async Task<ActionResult<MyQuizResponse>> Handle(
            Guid activityId,
            [FromServices] GetMyQuizHandler handler,
            CancellationToken cancellationToken)
        {
            var studentId = User.GetUserId();

            if (studentId is null)
            {
                return HandleFailure(Result.Failure(AuthErrors.SessionUserNotFound()));
            }

            var result = await handler.HandleAsync(studentId.Value, activityId, cancellationToken);

            return result.IsFailure ? HandleFailure(result) : Ok(result.Value);
        }
    }
}
