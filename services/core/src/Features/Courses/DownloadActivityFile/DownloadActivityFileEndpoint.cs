using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;

namespace QuestClass.Core.Features.Courses.DownloadActivityFile
{
    [Route("api/core/groups/{groupId:guid}/course/activities/{activityId:guid}/file")]
    [Tags("Courses")]
    public sealed class DownloadActivityFileEndpoint : ApiControllerBase
    {
        /// <summary>
        /// Downloads the file of a file activity (the group's teacher or a student in the group) as an attachment with
        /// the name it was uploaded with.
        /// </summary>
        /// <response code="200">The file.</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is an admin.</response>
        /// <response code="404">The caller may not see the group, or there is no such file activity (a hidden one for a
        /// student).</response>
        [HttpGet]
        [Authorize(Policy = AuthPolicies.TeacherOrStudent)]
        [ProducesResponseType(typeof(FileStreamResult), StatusCodes.Status200OK, "application/octet-stream")]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        public async Task<IActionResult> Handle(
            Guid groupId,
            Guid activityId,
            [FromServices] DownloadActivityFileHandler handler,
            CancellationToken cancellationToken)
        {
            var callerId = User.GetUserId();

            if (callerId is null)
            {
                return HandleFailure(Result.Failure(AuthErrors.SessionUserNotFound()));
            }

            // The policy lets in only these two roles.
            var callerRole = User.IsInRole(Role.Teacher.ToApiName()) ? Role.Teacher : Role.Student;

            var result = await handler.HandleAsync(groupId, callerId.Value, callerRole, activityId, cancellationToken);

            if (result.IsFailure)
            {
                return HandleFailure(result);
            }

            // Always a download, never shown inline: an uploaded file must not run as a page of this site.
            Response.Headers.XContentTypeOptions = "nosniff";
            Response.Headers.CacheControl = "private, no-store";

            return File(result.Value.Content, result.Value.ContentType, result.Value.FileName);
        }
    }
}
