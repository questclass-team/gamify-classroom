using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;
using QuestClass.Core.Features.Courses.Shared;

namespace QuestClass.Core.Features.Courses.UpdateAnnouncement
{
    [Route("api/core/groups/{groupId:guid}/course/announcements/{announcementId:guid}")]
    [Tags("Courses")]
    public sealed class UpdateAnnouncementEndpoint : ApiControllerBase
    {
        /// <summary>Edits an announcement (the group's teacher only); fields left out stay.</summary>
        /// <response code="200">The announcement after the change.</response>
        /// <response code="400">Invalid title or text.</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not a teacher.</response>
        /// <response code="404">The group is not the caller's, or the announcement is not in its course.</response>
        /// <response code="409">The group is archived.</response>
        [HttpPatch]
        [Authorize(Policy = AuthPolicies.Teacher)]
        [ProducesResponseType(typeof(CourseAnnouncementResponse), StatusCodes.Status200OK)]
        [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
        public async Task<ActionResult<CourseAnnouncementResponse>> Handle(
            Guid groupId,
            Guid announcementId,
            UpdateAnnouncementRequest request,
            [FromServices] UpdateAnnouncementHandler handler,
            CancellationToken cancellationToken)
        {
            var teacherId = User.GetUserId();

            if (teacherId is null)
            {
                return HandleFailure(Result.Failure(AuthErrors.SessionUserNotFound()));
            }

            var result = await handler.HandleAsync(groupId, teacherId.Value, announcementId, request, cancellationToken);

            return result.IsFailure ? HandleFailure(result) : Ok(result.Value);
        }
    }
}
