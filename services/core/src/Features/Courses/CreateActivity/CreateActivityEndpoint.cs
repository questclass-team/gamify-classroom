using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;
using QuestClass.Core.Features.Courses.CreateFileActivity;
using QuestClass.Core.Features.Courses.Shared;

namespace QuestClass.Core.Features.Courses.CreateActivity
{
    [Route("api/core/groups/{groupId:guid}/course/sections/{sectionId:guid}/activities")]
    [Tags("Courses")]
    public sealed class CreateActivityEndpoint : ApiControllerBase
    {
        /// <summary>
        /// Adds an activity at the end of a section (the group's teacher only). A page, link, meeting, assignment or
        /// quiz is sent as JSON (fields of the other kinds are ignored); a file as multipart/form-data with <c>kind=file</c>,
        /// the file (PDF, document, sheet, presentation, text, ZIP or image, at most 20 MB), title, summary and hidden.
        /// An assignment needs <c>dueAt</c> and <c>maxPoints</c> (1–1000); its work is handed in and graded through
        /// <c>…/activities/{activityId}/submission(s)</c>.
        /// </summary>
        /// <response code="201">The new activity.</response>
        /// <response code="400">Invalid kind or fields (errors keyed by field; <c>errors.File</c> for the file).</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not a teacher.</response>
        /// <response code="404">The group is not the caller's, or the section is not in its course.</response>
        /// <response code="409">The group is archived.</response>
        /// <response code="413">The request is larger than 21 MB (answered by nginx).</response>
        [HttpPost]
        [Consumes("application/json")]
        [AlsoConsumesForm(typeof(CreateFileActivityRequest))]
        [Authorize(Policy = AuthPolicies.Teacher)]
        [ProducesResponseType(typeof(CourseActivityResponse), StatusCodes.Status201Created)]
        [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status413PayloadTooLarge)]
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
