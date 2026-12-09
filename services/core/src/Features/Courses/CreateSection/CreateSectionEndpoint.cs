using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;
using QuestClass.Core.Features.Courses.Shared;

namespace QuestClass.Core.Features.Courses.CreateSection
{
    [Route("api/core/groups/{groupId:guid}/course/sections")]
    [Tags("Courses")]
    public sealed class CreateSectionEndpoint : ApiControllerBase
    {
        /// <summary>Adds a section at the end of the course (the group's teacher only).</summary>
        /// <response code="201">The new section, without activities.</response>
        /// <response code="400">Invalid title or summary.</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not a teacher.</response>
        /// <response code="404">The group does not exist or belongs to another teacher.</response>
        /// <response code="409">The group is archived.</response>
        [HttpPost]
        [Authorize(Policy = AuthPolicies.Teacher)]
        [ProducesResponseType(typeof(CourseSectionResponse), StatusCodes.Status201Created)]
        [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
        public async Task<ActionResult<CourseSectionResponse>> Handle(
            Guid groupId,
            CreateSectionRequest request,
            [FromServices] CreateSectionHandler handler,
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
