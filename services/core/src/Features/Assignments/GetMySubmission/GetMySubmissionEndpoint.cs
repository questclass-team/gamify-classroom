using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Assignments.Shared;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;

namespace QuestClass.Core.Features.Assignments.GetMySubmission
{
    [Route("api/core/groups/{groupId:guid}/course/activities/{activityId:guid}/submission")]
    [Tags("Assignments")]
    public sealed class GetMySubmissionEndpoint : ApiControllerBase
    {
        /// <summary>
        /// The caller's own work on an assignment (a student in the group): status <c>none</c> with empty fields
        /// before the first hand-in.
        /// </summary>
        /// <response code="200">The caller's work.</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not a student.</response>
        /// <response code="404">The caller is not in the group, or there is no such assignment (a hidden one too).</response>
        [HttpGet]
        [Authorize(Policy = AuthPolicies.Student)]
        [ProducesResponseType(typeof(SubmissionResponse), StatusCodes.Status200OK)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        public async Task<ActionResult<SubmissionResponse>> Handle(
            Guid groupId,
            Guid activityId,
            [FromServices] GetMySubmissionHandler handler,
            CancellationToken cancellationToken)
        {
            var studentId = User.GetUserId();

            if (studentId is null)
            {
                return HandleFailure(Result.Failure(AuthErrors.SessionUserNotFound()));
            }

            var result = await handler.HandleAsync(groupId, studentId.Value, activityId, cancellationToken);

            return result.IsFailure ? HandleFailure(result) : Ok(result.Value);
        }
    }
}
