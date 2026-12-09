using System.Net;
using System.Net.Http.Json;
using QuestClass.Core.Entities;
using QuestClass.Core.IntegrationTests.Infrastructure;
using Shouldly;

namespace QuestClass.Core.IntegrationTests.Features.Courses
{
    /// <summary>
    /// NFR-02 for every course endpoint and every kind of caller. Bodies are valid, so each answer comes from the access
    /// rules and never from validation.
    /// </summary>
    public sealed class CourseAccessTests : CourseTestBase
    {
        private Guid _sectionId;
        private Guid _activityId;
        private Guid _announcementId;
        private Guid _fileActivityId;

        public CourseAccessTests(IntegrationTestFixture fixture)
            : base(fixture)
        {
        }

        public static TheoryData<string> Endpoints()
        {
            return new TheoryData<string>(_endpoints.Select(endpoint => endpoint.Name));
        }

        private static readonly (string Name, string Method, string Path, bool Reads, object? Body)[] _endpoints =
        [
            ("GET course", "GET", "", true, null),
            ("PUT course", "PUT", "", false, new { about = "", code = "", startsOn = (string?)null, endsOn = (string?)null, breaks = Array.Empty<object>() }),
            ("POST section", "POST", "/sections", false, new { title = "Nowa" }),
            ("PATCH section", "PATCH", "/sections/{section}", false, new { title = "Zmiana" }),
            ("DELETE section", "DELETE", "/sections/{section}", false, null),
            ("PUT section order", "PUT", "/sections/order", false, "sections"),
            ("POST activity", "POST", "/sections/{section}/activities", false, new { kind = "page", title = "Strona" }),
            ("PATCH activity", "PATCH", "/activities/{activity}", false, new { title = "Zmiana" }),
            ("DELETE activity", "DELETE", "/activities/{activity}", false, null),
            ("PUT activity order", "PUT", "/sections/{section}/activities/order", false, "activities"),
            ("POST announcement", "POST", "/announcements", false, new { title = "Tytuł", body = "Treść" }),
            ("PATCH announcement", "PATCH", "/announcements/{announcement}", false, new { title = "Zmiana" }),
            ("DELETE announcement", "DELETE", "/announcements/{announcement}", false, null),
            ("POST file activity", "POST", "/sections/{section}/activities", false, "file activity form"),
            ("PUT activity file", "PUT", "/activities/{file}/file", false, "file form"),
            ("GET activity file", "GET", "/activities/{file}/file", true, null),
            ("PUT banner", "PUT", "/banner", false, "banner form"),
            ("PATCH banner", "PATCH", "/banner", false, new { focusX = 0.3, focusY = 0.7 }),
            ("DELETE banner", "DELETE", "/banner", false, null)
        ];

        [Theory]
        [MemberData(nameof(Endpoints))]
        public async Task Endpoint_ShouldAnswerEveryKindOfCallerByTheRules(string name)
        {
            await GivenCourseAsync();
            var otherTeacher = await AddUserAsync("mwisniewski", Role.Teacher);
            var outsider = await AddUserAsync("pzielinski");
            var admin = await AddUserAsync("admin", Role.Admin);
            var endpoint = _endpoints.Single(item => item.Name == name);

            (await SendAsync(endpoint, Student)).StatusCode.ShouldBe(endpoint.Reads ? HttpStatusCode.OK : HttpStatusCode.Forbidden);
            (await SendAsync(endpoint, outsider)).StatusCode.ShouldBe(endpoint.Reads ? HttpStatusCode.NotFound : HttpStatusCode.Forbidden);
            (await SendAsync(endpoint, otherTeacher)).StatusCode.ShouldBe(HttpStatusCode.NotFound);
            (await SendAsync(endpoint, admin)).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
            (await SendAsync(endpoint, caller: null)).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        }

        [Theory]
        [MemberData(nameof(Endpoints))]
        public async Task Endpoint_InAnArchivedGroup_ShouldStillReadButRefuseEveryChange(string name)
        {
            await GivenCourseAsync();
            (await SendAsAsync(Teacher, HttpMethod.Post, $"/api/core/groups/{Group.Id}/archive")).StatusCode.ShouldBe(HttpStatusCode.OK);
            var endpoint = _endpoints.Single(item => item.Name == name);

            var response = await SendAsync(endpoint, Teacher);

            if (endpoint.Reads)
            {
                response.StatusCode.ShouldBe(HttpStatusCode.OK);
            }
            else
            {
                (await response.ShouldBeProblemAsync(HttpStatusCode.Conflict)).Title().ShouldBe("Groups.Archived");
            }
        }

        private async Task GivenCourseAsync()
        {
            await GivenGroupAsync();
            _sectionId = (await CreateSectionAsync("Tydzień 1")).Id;
            _activityId = (await CreatePageAsync(_sectionId, "Strona")).Id;
            _announcementId = (await CreateAnnouncementAsync("Witamy", "Treść")).Id;
            _fileActivityId = (await CreateFileActivityAsync(_sectionId)).Id;
            await UploadBannerAsync();
        }

        private Task<HttpResponseMessage> SendAsync(
            (string Name, string Method, string Path, bool Reads, object? Body) endpoint,
            User? caller)
        {
            var url = CourseUrl + endpoint.Path
                .Replace("{section}", _sectionId.ToString())
                .Replace("{activity}", _activityId.ToString())
                .Replace("{announcement}", _announcementId.ToString())
                .Replace("{file}", _fileActivityId.ToString());
            var body = endpoint.Body switch
            {
                "sections" => new { sectionIds = new[] { _sectionId } },
                "activities" => new { activityIds = new[] { _activityId, _fileActivityId } },
                "file activity form" => FileActivityForm("Zadania.pdf", PdfBytes()),
                "file form" => Form(("Zadania.pdf", PdfBytes(), "application/pdf")),
                "banner form" => Form(("baner.png", PngBytes(), "image/png")),
                _ => endpoint.Body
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
