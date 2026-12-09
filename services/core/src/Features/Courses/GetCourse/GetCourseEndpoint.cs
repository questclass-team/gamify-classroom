using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;
using QuestClass.Core.Features.Courses.Shared;

namespace QuestClass.Core.Features.Courses.GetCourse
{
    [Route("api/core/groups/{groupId:guid}/course")]
    [Tags("Courses")]
    public sealed class GetCourseEndpoint : ApiControllerBase
    {
        /// <summary>
        /// The course of a group: description, term, breaks, sections with activities and announcements (the group's
        /// teacher or a student in it). A student never receives hidden activities; <c>canEdit</c> is true only for
        /// the teacher of an active group. A course nobody has filled in yet is empty.
        /// </summary>
        /// <response code="200">The course.</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is neither a teacher nor a student (an admin).</response>
        /// <response code="404">The group does not exist, or the caller is neither its teacher nor a student in it.</response>
        [HttpGet]
        [Authorize(Policy = AuthPolicies.TeacherOrStudent)]
        [ProducesResponseType(typeof(CourseResponse), StatusCodes.Status200OK)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        public async Task<ActionResult<CourseResponse>> Handle(
            Guid groupId,
            [FromServices] GetCourseHandler handler,
            CancellationToken cancellationToken)
        {
            var callerId = User.GetUserId();

            if (callerId is null)
            {
                return HandleFailure(Result.Failure(AuthErrors.SessionUserNotFound()));
            }

            // The policy lets in only these two roles.
            var callerRole = User.IsInRole(Role.Teacher.ToApiName()) ? Role.Teacher : Role.Student;

            var result = await handler.HandleAsync(groupId, callerId.Value, callerRole, cancellationToken);

            if (result.IsFailure)
            {
                return HandleFailure(result);
            }

            return Ok(result.Value);
        }
    }
}
