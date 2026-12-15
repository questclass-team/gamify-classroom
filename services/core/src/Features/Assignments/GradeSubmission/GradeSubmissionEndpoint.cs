using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Assignments.Shared;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;

namespace QuestClass.Core.Features.Assignments.GradeSubmission
{
    [Route("api/core/groups/{groupId:guid}/course/activities/{activityId:guid}/submissions/{studentId:guid}/grade")]
    [Tags("Assignments")]
    public sealed class GradeSubmissionEndpoint : ApiControllerBase
    {
        /// <summary>
        /// Grades or regrades a student's work (the group's teacher only), also when nothing was handed in. A graded
        /// hand-in can no longer be changed by the student. Points above those already sent go to Game as a reward
        /// "Zadanie: title" (<c>grade.rewardedPoints</c>); a lower grade takes nothing back.
        /// </summary>
        /// <response code="200">The student's work with the grade.</response>
        /// <response code="400">Invalid points or comment (<c>errors.Points</c>, <c>errors.Feedback</c>).</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not a teacher.</response>
        /// <response code="404">The group is not the caller's, there is no such assignment, or the student is not in the group.</response>
        /// <response code="409">The group is archived, or the work changed in the meantime.</response>
        [HttpPut]
        [Authorize(Policy = AuthPolicies.Teacher)]
        [ProducesResponseType(typeof(SubmissionRowResponse), StatusCodes.Status200OK)]
        [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
        public async Task<ActionResult<SubmissionRowResponse>> Handle(
            Guid groupId,
            Guid activityId,
            Guid studentId,
            GradeSubmissionRequest request,
            [FromServices] GradeSubmissionHandler handler,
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
                request,
                cancellationToken);

            return result.IsFailure ? HandleFailure(result) : Ok(result.Value);
        }
    }
}
