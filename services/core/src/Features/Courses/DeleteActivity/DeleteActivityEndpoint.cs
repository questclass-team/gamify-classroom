using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;

namespace QuestClass.Core.Features.Courses.DeleteActivity
{
    [Route("api/core/groups/{groupId:guid}/course/activities/{activityId:guid}")]
    [Tags("Courses")]
    public sealed class DeleteActivityEndpoint : ApiControllerBase
    {
        /// <summary>Deletes an activity (the group's teacher only).</summary>
        /// <response code="204">The activity is deleted.</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not a teacher.</response>
        /// <response code="404">The group is not the caller's, or the activity is not in its course.</response>
        /// <response code="409">The group is archived.</response>
        [HttpDelete]
        [Authorize(Policy = AuthPolicies.Teacher)]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
        public async Task<IActionResult> Handle(
            Guid groupId,
            Guid activityId,
            [FromServices] DeleteActivityHandler handler,
            CancellationToken cancellationToken)
        {
            var teacherId = User.GetUserId();

            if (teacherId is null)
            {
                return HandleFailure(Result.Failure(AuthErrors.SessionUserNotFound()));
            }

            var result = await handler.HandleAsync(groupId, teacherId.Value, activityId, cancellationToken);

            return result.IsFailure ? HandleFailure(result) : NoContent();
        }
    }
}
