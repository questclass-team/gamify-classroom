using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;

namespace QuestClass.Core.Features.Assignments.WithdrawWork
{
    [Route("api/core/groups/{groupId:guid}/course/activities/{activityId:guid}/submission")]
    [Tags("Assignments")]
    public sealed class WithdrawWorkEndpoint : ApiControllerBase
    {
        /// <summary>
        /// Withdraws the caller's hand-in with its files (a student in the group) while it could still be changed.
        /// </summary>
        /// <response code="204">The hand-in is withdrawn.</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not a student.</response>
        /// <response code="404">
        /// The caller is not in the group, there is no such assignment, or nothing is handed in
        /// (<c>Assignments.SubmissionNotFound</c>).
        /// </response>
        /// <response code="409">
        /// The work is graded, the deadline has passed without late work, the group is archived, or the work changed in
        /// the meantime.
        /// </response>
        [HttpDelete]
        [Authorize(Policy = AuthPolicies.Student)]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
        public async Task<IActionResult> Handle(
            Guid groupId,
            Guid activityId,
            [FromServices] WithdrawWorkHandler handler,
            CancellationToken cancellationToken)
        {
            var studentId = User.GetUserId();

            if (studentId is null)
            {
                return HandleFailure(Result.Failure(AuthErrors.SessionUserNotFound()));
            }

            var result = await handler.HandleAsync(groupId, studentId.Value, activityId, cancellationToken);

            return result.IsFailure ? HandleFailure(result) : NoContent();
        }
    }
}
