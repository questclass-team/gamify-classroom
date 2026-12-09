using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;
using QuestClass.Core.Features.Courses.Shared;

namespace QuestClass.Core.Features.Courses.ReorderSections
{
    [Route("api/core/groups/{groupId:guid}/course/sections/order")]
    [Tags("Courses")]
    public sealed class ReorderSectionsEndpoint : ApiControllerBase
    {
        /// <summary>
        /// Saves the order of the course's sections (the group's teacher only). The list must hold every section id of
        /// the course exactly once.
        /// </summary>
        /// <response code="200">All sections with their activities, in the new order.</response>
        /// <response code="400">The list is missing, has a duplicate, a foreign id or leaves a section out (<c>errors.SectionIds</c>).</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not a teacher.</response>
        /// <response code="404">The group does not exist or belongs to another teacher.</response>
        /// <response code="409">The group is archived.</response>
        [HttpPut]
        [Authorize(Policy = AuthPolicies.Teacher)]
        [ProducesResponseType(typeof(IReadOnlyList<CourseSectionResponse>), StatusCodes.Status200OK)]
        [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
        public async Task<ActionResult<IReadOnlyList<CourseSectionResponse>>> Handle(
            Guid groupId,
            ReorderSectionsRequest request,
            [FromServices] ReorderSectionsHandler handler,
            CancellationToken cancellationToken)
        {
            var teacherId = User.GetUserId();

            if (teacherId is null)
            {
                return HandleFailure(Result.Failure(AuthErrors.SessionUserNotFound()));
            }

            var result = await handler.HandleAsync(groupId, teacherId.Value, request, cancellationToken);

            return result.IsFailure ? HandleFailure(result) : Ok(result.Value);
        }
    }
}
