using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;
using QuestClass.Core.Features.Courses.Shared;

namespace QuestClass.Core.Features.Courses.UpdateActivity
{
    [Route("api/core/groups/{groupId:guid}/course/activities/{activityId:guid}")]
    [Tags("Courses")]
    public sealed class UpdateActivityEndpoint : ApiControllerBase
    {
        /// <summary>
        /// Changes an activity (the group's teacher only): only the properties sent change, fields of other kinds are
        /// ignored, and <c>sectionId</c> moves it to the end of that section. For a meeting, <c>null</c> removes the
        /// room (<c>url</c>) and the end (<c>endsAt</c>). An assignment's <c>maxPoints</c> cannot go below a grade
        /// already given.
        /// </summary>
        /// <response code="200">The activity after the change.</response>
        /// <response code="400">Invalid fields (errors keyed by field).</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not a teacher.</response>
        /// <response code="404">The group is not the caller's, or the activity or target section is not in its course.</response>
        /// <response code="409">The group is archived.</response>
        [HttpPatch]
        [Authorize(Policy = AuthPolicies.Teacher)]
        [ProducesResponseType(typeof(CourseActivityResponse), StatusCodes.Status200OK)]
        [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
        public async Task<ActionResult<CourseActivityResponse>> Handle(
            Guid groupId,
            Guid activityId,
            UpdateActivityRequest request,
            [FromServices] UpdateActivityHandler handler,
            CancellationToken cancellationToken)
        {
            var teacherId = User.GetUserId();

            if (teacherId is null)
            {
                return HandleFailure(Result.Failure(AuthErrors.SessionUserNotFound()));
            }

            var result = await handler.HandleAsync(groupId, teacherId.Value, activityId, request, cancellationToken);

            return result.IsFailure ? HandleFailure(result) : Ok(result.Value);
        }
    }
}
