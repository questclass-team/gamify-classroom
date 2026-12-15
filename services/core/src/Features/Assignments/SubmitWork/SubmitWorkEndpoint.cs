using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Common.Storage;
using QuestClass.Core.Features.Assignments.Shared;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;

namespace QuestClass.Core.Features.Assignments.SubmitWork
{
    [Route("api/core/groups/{groupId:guid}/course/activities/{activityId:guid}/submission")]
    [Tags("Assignments")]
    public sealed class SubmitWorkEndpoint : ApiControllerBase
    {
        /// <summary>
        /// Hands the caller's work in or replaces it (a student in the group), as multipart/form-data: <c>text</c>, new
        /// <c>files</c> and the <c>keepFileIds</c> of the current hand-in to keep; the other earlier files are dropped.
        /// At least some text or one file, at most 5 files, each a course file type of at most 20 MB. Before the
        /// deadline the work is on time; after it only when the assignment takes late work, and then marked late.
        /// </summary>
        /// <response code="200">The work as handed in.</response>
        /// <response code="400">
        /// Invalid answer or files (<c>errors.Text</c>, <c>errors.Files</c>, <c>errors.Submission</c> when empty).
        /// </response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not a student.</response>
        /// <response code="404">The caller is not in the group, or there is no such assignment (a hidden one too).</response>
        /// <response code="409">
        /// The work is graded (<c>Assignments.Graded</c>), the deadline has passed without late work
        /// (<c>Assignments.Closed</c>), the group is archived, or the work changed in the meantime.
        /// </response>
        /// <response code="413">The request is larger than 101 MB (answered by nginx).</response>
        [HttpPut]
        [Consumes("multipart/form-data")]
        [Authorize(Policy = AuthPolicies.Student)]
        [RequestSizeLimit(MediaLimits.SubmissionRequestMaxBytes)]
        [RequestFormLimits(MultipartBodyLengthLimit = MediaLimits.SubmissionRequestMaxBytes)]
        [ProducesResponseType(typeof(SubmissionResponse), StatusCodes.Status200OK)]
        [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status413PayloadTooLarge)]
        public async Task<ActionResult<SubmissionResponse>> Handle(
            Guid groupId,
            Guid activityId,
            [FromForm] SubmitWorkRequest request,
            [FromServices] SubmitWorkHandler handler,
            CancellationToken cancellationToken)
        {
            var studentId = User.GetUserId();

            if (studentId is null)
            {
                return HandleFailure(Result.Failure(AuthErrors.SessionUserNotFound()));
            }

            var result = await handler.HandleAsync(groupId, studentId.Value, activityId, request, cancellationToken);

            return result.IsFailure ? HandleFailure(result) : Ok(result.Value);
        }
    }
}
