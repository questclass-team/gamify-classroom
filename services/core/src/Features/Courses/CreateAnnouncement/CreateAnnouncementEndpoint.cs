using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;
using QuestClass.Core.Features.Courses.Shared;

namespace QuestClass.Core.Features.Courses.CreateAnnouncement
{
    [Route("api/core/groups/{groupId:guid}/course/announcements")]
    [Tags("Courses")]
    public sealed class CreateAnnouncementEndpoint : ApiControllerBase
    {
        /// <summary>Posts an announcement in the course (the group's teacher only).</summary>
        /// <response code="201">The new announcement with the author's name.</response>
        /// <response code="400">Invalid title or text.</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not a teacher.</response>
        /// <response code="404">The group does not exist or belongs to another teacher.</response>
        /// <response code="409">The group is archived.</response>
        [HttpPost]
        [Authorize(Policy = AuthPolicies.Teacher)]
        [ProducesResponseType(typeof(CourseAnnouncementResponse), StatusCodes.Status201Created)]
        [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
        public async Task<ActionResult<CourseAnnouncementResponse>> Handle(
            Guid groupId,
            CreateAnnouncementRequest request,
            [FromServices] CreateAnnouncementHandler handler,
            CancellationToken cancellationToken)
        {
            var teacherId = User.GetUserId();

            if (teacherId is null)
            {
                return HandleFailure(Result.Failure(AuthErrors.SessionUserNotFound()));
            }

            var result = await handler.HandleAsync(groupId, teacherId.Value, request, cancellationToken);

            return result.IsFailure
                ? HandleFailure(result)
                : StatusCode(StatusCodes.Status201Created, result.Value);
        }
    }
}
