using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Assignments.Shared;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;

namespace QuestClass.Core.Features.Assignments.ListSubmissions
{
    [Route("api/core/groups/{groupId:guid}/course/activities/{activityId:guid}/submissions")]
    [Tags("Assignments")]
    public sealed class ListSubmissionsEndpoint : ApiControllerBase
    {
        /// <summary>
        /// Every student of the group with their work on the assignment, handed in or not, sorted by name (the group's
        /// teacher only; also for an archived group).
        /// </summary>
        /// <response code="200">One row per student of the group.</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not a teacher.</response>
        /// <response code="404">The group is not the caller's, or there is no such assignment in its course.</response>
        [HttpGet]
        [Authorize(Policy = AuthPolicies.Teacher)]
        [ProducesResponseType(typeof(IReadOnlyList<SubmissionRowResponse>), StatusCodes.Status200OK)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        public async Task<ActionResult<IReadOnlyList<SubmissionRowResponse>>> Handle(
            Guid groupId,
            Guid activityId,
            [FromServices] ListSubmissionsHandler handler,
            CancellationToken cancellationToken)
        {
            var teacherId = User.GetUserId();

            if (teacherId is null)
            {
                return HandleFailure(Result.Failure(AuthErrors.SessionUserNotFound()));
            }

            var result = await handler.HandleAsync(groupId, teacherId.Value, activityId, cancellationToken);

            return result.IsFailure ? HandleFailure(result) : Ok(result.Value);
        }
    }
}
