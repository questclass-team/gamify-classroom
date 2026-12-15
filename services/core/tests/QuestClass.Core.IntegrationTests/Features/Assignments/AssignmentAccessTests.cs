using System.Net;
using System.Net.Http.Json;
using QuestClass.Core.Entities;
using QuestClass.Core.IntegrationTests.Infrastructure;
using Shouldly;

namespace QuestClass.Core.IntegrationTests.Features.Assignments
{
    /// <summary>
    /// NFR-02 for every assignment endpoint and every kind of caller. Bodies are valid, so each answer comes from the
    /// access rules and never from validation. A student reaches only their own work; the group's teacher everyone's.
    /// </summary>
    public sealed class AssignmentAccessTests : AssignmentTestBase
    {
        private Guid _activityId;
        private Guid _fileId;

        public AssignmentAccessTests(IntegrationTestFixture fixture)
            : base(fixture)
        {
        }

        public static TheoryData<string> Endpoints()
        {
            return new TheoryData<string>(_endpoints.Select(endpoint => endpoint.Name));
        }

        /// <summary>Member endpoints are the student's own; the others are the teacher's.</summary>
        private static readonly (string Name, string Method, string Path, bool Member, HttpStatusCode Success)[] _endpoints =
        [
            ("GET my work", "GET", "/submission", true, HttpStatusCode.OK),
            ("PUT my work", "PUT", "/submission", true, HttpStatusCode.OK),
            ("DELETE my work", "DELETE", "/submission", true, HttpStatusCode.NoContent),
            ("GET my file", "GET", "/submission/files/{file}", true, HttpStatusCode.OK),
            ("GET all work", "GET", "/submissions", false, HttpStatusCode.OK),
            ("GET student's file", "GET", "/submissions/{student}/files/{file}", false, HttpStatusCode.OK),
            ("PUT grade", "PUT", "/submissions/{student}/grade", false, HttpStatusCode.OK)
        ];

        [Theory]
        [MemberData(nameof(Endpoints))]
        public async Task Endpoint_ShouldAnswerEveryKindOfCallerByTheRules(string name)
        {
            await GivenHandInAsync();
            var otherTeacher = await AddUserAsync("mwisniewski", Role.Teacher);
            var outsider = await AddUserAsync("pzielinski");
            var admin = await AddUserAsync("admin", Role.Admin);
            var endpoint = _endpoints.Single(item => item.Name == name);

            (await SendAsync(endpoint, endpoint.Member ? Teacher : Student))
                .StatusCode.ShouldBe(HttpStatusCode.Forbidden);
            (await SendAsync(endpoint, outsider))
                .StatusCode.ShouldBe(endpoint.Member ? HttpStatusCode.NotFound : HttpStatusCode.Forbidden);
            (await SendAsync(endpoint, otherTeacher))
                .StatusCode.ShouldBe(endpoint.Member ? HttpStatusCode.Forbidden : HttpStatusCode.NotFound);
            (await SendAsync(endpoint, admin)).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
            (await SendAsync(endpoint, caller: null)).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
            (await SendAsync(endpoint, endpoint.Member ? Student : Teacher)).StatusCode.ShouldBe(endpoint.Success);
        }

        private async Task GivenHandInAsync()
        {
            await GivenCourseSectionAsync();
            _activityId = (await CreateAssignmentAsync()).Id;
            _fileId = (await SubmitAsync(_activityId, WorkForm(files: [("praca.pdf", PdfBytes())]))).Files[0].Id;
        }

        private Task<HttpResponseMessage> SendAsync(
            (string Name, string Method, string Path, bool Member, HttpStatusCode Success) endpoint,
            User? caller)
        {
            var url = ActivityUrl(_activityId) + endpoint.Path
                .Replace("{file}", _fileId.ToString())
                .Replace("{student}", Student.Id.ToString());
            object? body = endpoint.Name switch
            {
                "PUT my work" => WorkForm("Praca", keep: [_fileId]),
                "PUT grade" => new { points = 5, feedback = "" },
                _ => null
            };
            var method = new HttpMethod(endpoint.Method);

            if (caller is not null)
            {
                return SendAsAsync(caller, method, url, body);
            }

            var request = new HttpRequestMessage(method, url);

            if (body is not null)
            {
                request.Content = body as HttpContent ?? JsonContent.Create(body);
            }

            return Client.SendAsync(request);
        }
    }
}
