using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;
using QuestClass.Core.Features.Courses.Shared;

namespace QuestClass.Core.Features.Courses.CreateActivity
{
    [Route("api/core/groups/{groupId:guid}/course/sections/{sectionId:guid}/activities")]
    [Tags("Courses")]
    public sealed class CreateActivityEndpoint : ApiControllerBase
    {
        /// <summary>
        /// Adds a page, link or meeting at the end of a section (the group's teacher only). Fields of the other kinds
        /// are ignored.
        /// </summary>
        /// <response code="201">The new activity.</response>
        /// <response code="400">Invalid kind or fields (errors keyed by field).</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not a teacher.</response>
        /// <response code="404">The group is not the caller's, or the section is not in its course.</response>
        /// <response code="409">The group is archived.</response>
        [HttpPost]
        [Consumes("application/json")]
        [Authorize(Policy = AuthPolicies.Teacher)]
        [ProducesResponseType(typeof(CourseActivityResponse), StatusCodes.Status201Created)]
        [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
        public async Task<ActionResult<CourseActivityResponse>> Handle(
            Guid groupId,
            Guid sectionId,
            CreateActivityRequest request,
            [FromServices] CreateActivityHandler handler,
            CancellationToken cancellationToken)
        {
            var teacherId = User.GetUserId();

            if (teacherId is null)
            {
                return HandleFailure(Result.Failure(AuthErrors.SessionUserNotFound()));
            }

            var result = await handler.HandleAsync(groupId, teacherId.Value, sectionId, request, cancellationToken);

            return result.IsFailure
                ? HandleFailure(result)
                : StatusCode(StatusCodes.Status201Created, result.Value);
        }
    }
}
