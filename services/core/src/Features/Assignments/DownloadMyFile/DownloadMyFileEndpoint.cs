using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Assignments.Shared;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;

namespace QuestClass.Core.Features.Assignments.DownloadMyFile
{
    [Route("api/core/groups/{groupId:guid}/course/activities/{activityId:guid}/submission/files/{fileId:guid}")]
    [Tags("Assignments")]
    public sealed class DownloadMyFileEndpoint : ApiControllerBase
    {
        /// <summary>Downloads a file of the caller's own hand-in (a student in the group) as an attachment.</summary>
        /// <response code="200">The file.</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not a student.</response>
        /// <response code="404">The caller is not in the group, there is no such assignment, or the file is not theirs.</response>
        [HttpGet]
        [Authorize(Policy = AuthPolicies.Student)]
        [ProducesResponseType(typeof(FileStreamResult), StatusCodes.Status200OK, "application/octet-stream")]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        public async Task<IActionResult> Handle(
            Guid groupId,
            Guid activityId,
            Guid fileId,
            [FromServices] DownloadMyFileHandler handler,
            CancellationToken cancellationToken)
        {
            var studentId = User.GetUserId();

            if (studentId is null)
            {
                return HandleFailure(Result.Failure(AuthErrors.SessionUserNotFound()));
            }

            var result = await handler.HandleAsync(groupId, studentId.Value, activityId, fileId, cancellationToken);

            return result.IsFailure ? HandleFailure(result) : this.Download(result.Value);
        }
    }
}
