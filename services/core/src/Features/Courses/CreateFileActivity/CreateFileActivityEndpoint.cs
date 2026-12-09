using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Common.Storage;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;
using QuestClass.Core.Features.Courses.Shared;

namespace QuestClass.Core.Features.Courses.CreateFileActivity
{
    /// <summary>
    /// The multipart twin of <c>CreateActivityEndpoint</c>: the same address, chosen by the request's content type. The
    /// document shows both bodies on one operation (<see cref="AlsoConsumesFormAttribute"/>).
    /// </summary>
    [Route("api/core/groups/{groupId:guid}/course/sections/{sectionId:guid}/activities")]
    [Tags("Courses")]
    public sealed class CreateFileActivityEndpoint : ApiControllerBase
    {
        [HttpPost]
        [Consumes("multipart/form-data")]
        [Authorize(Policy = AuthPolicies.Teacher)]
        [RequestSizeLimit(MediaLimits.RequestMaxBytes)]
        [ProducesResponseType(typeof(CourseActivityResponse), StatusCodes.Status201Created)]
        public async Task<ActionResult<CourseActivityResponse>> Handle(
            Guid groupId,
            Guid sectionId,
            [FromForm] CreateFileActivityRequest request,
            [FromServices] CreateFileActivityHandler handler,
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
