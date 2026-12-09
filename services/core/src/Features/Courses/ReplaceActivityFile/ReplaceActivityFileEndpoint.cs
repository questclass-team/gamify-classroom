using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Common.Storage;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;
using QuestClass.Core.Features.Courses.Shared;

namespace QuestClass.Core.Features.Courses.ReplaceActivityFile
{
    [Route("api/core/groups/{groupId:guid}/course/activities/{activityId:guid}/file")]
    [Tags("Courses")]
    public sealed class ReplaceActivityFileEndpoint : ApiControllerBase
    {
        /// <summary>
        /// Replaces the file of a file activity (the group's teacher only). The type is decided by the file's extension
        /// and content, not by the type the browser sends.
        /// </summary>
        /// <response code="200">The activity with the new file.</response>
        /// <response code="400">No file, a type that is not accepted, an empty file or one over 20 MB, or not a file
        /// activity (<c>errors.File</c>).</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not a teacher.</response>
        /// <response code="404">The group is not the caller's, or the activity is not in its course.</response>
        /// <response code="409">The group is archived.</response>
        /// <response code="413">The request is larger than 21 MB (answered by nginx).</response>
        [HttpPut]
        [Consumes("multipart/form-data")]
        [Authorize(Policy = AuthPolicies.Teacher)]
        [RequestSizeLimit(MediaLimits.RequestMaxBytes)]
        [ProducesResponseType(typeof(CourseActivityResponse), StatusCodes.Status200OK)]
        [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status413PayloadTooLarge)]
        public async Task<ActionResult<CourseActivityResponse>> Handle(
            Guid groupId,
            Guid activityId,
            [FromForm] ReplaceActivityFileRequest request,
            [FromServices] ReplaceActivityFileHandler handler,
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
