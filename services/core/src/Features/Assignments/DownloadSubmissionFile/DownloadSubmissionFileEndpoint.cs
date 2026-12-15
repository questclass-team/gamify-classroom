using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Assignments.Shared;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;

namespace QuestClass.Core.Features.Assignments.DownloadSubmissionFile
{
    [Route("api/core/groups/{groupId:guid}/course/activities/{activityId:guid}/submissions/{studentId:guid}/files/{fileId:guid}")]
    [Tags("Assignments")]
    public sealed class DownloadSubmissionFileEndpoint : ApiControllerBase
    {
        /// <summary>Downloads a file of a student's hand-in (the group's teacher only) as an attachment.</summary>
        /// <response code="200">The file.</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not a teacher.</response>
        /// <response code="404">
        /// The group is not the caller's, there is no such assignment, the student is not in the group, or the file is
        /// not part of their work.
        /// </response>
        [HttpGet]
        [Authorize(Policy = AuthPolicies.Teacher)]
        [ProducesResponseType(typeof(FileStreamResult), StatusCodes.Status200OK, "application/octet-stream")]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        public async Task<IActionResult> Handle(
            Guid groupId,
            Guid activityId,
            Guid studentId,
            Guid fileId,
            [FromServices] DownloadSubmissionFileHandler handler,
            CancellationToken cancellationToken)
        {
            var teacherId = User.GetUserId();

            if (teacherId is null)
            {
                return HandleFailure(Result.Failure(AuthErrors.SessionUserNotFound()));
            }

            var result = await handler.HandleAsync(
                groupId,
                teacherId.Value,
                activityId,
                studentId,
                fileId,
                cancellationToken);

            return result.IsFailure ? HandleFailure(result) : this.Download(result.Value);
        }
    }
}
