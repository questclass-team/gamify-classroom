using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;
using QuestClass.Core.Features.Grades.Shared;

namespace QuestClass.Core.Features.Grades.GetMyGrades
{
    [Route("api/core/groups/{groupId:guid}/course/grades/me")]
    [Tags("Grades")]
    public sealed class GetMyGradesEndpoint : ApiControllerBase
    {
        /// <summary>
        /// The caller's own grades (a student in the group; also for an archived group), without hidden activities and
        /// without anything about other students.
        /// </summary>
        /// <response code="200">The caller's grades.</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not a student.</response>
        /// <response code="404">The caller is not in the group.</response>
        [HttpGet]
        [Authorize(Policy = AuthPolicies.Student)]
        [ProducesResponseType(typeof(MyGradesResponse), StatusCodes.Status200OK)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        public async Task<ActionResult<MyGradesResponse>> Handle(
            Guid groupId,
            [FromServices] GetMyGradesHandler handler,
            CancellationToken cancellationToken)
        {
            var studentId = User.GetUserId();

            if (studentId is null)
            {
                return HandleFailure(Result.Failure(AuthErrors.SessionUserNotFound()));
            }

            var result = await handler.HandleAsync(groupId, studentId.Value, cancellationToken);

            return result.IsFailure
                ? HandleFailure(result)
                : Ok(result.Value);
        }
    }
}
