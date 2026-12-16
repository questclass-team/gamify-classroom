using System.Net;
using System.Net.Http.Json;
using QuestClass.Core.Entities;
using QuestClass.Core.IntegrationTests.Infrastructure;
using Shouldly;

namespace QuestClass.Core.IntegrationTests.Features.Quizzes
{
    /// <summary>
    /// NFR-02 for every quiz endpoint and every kind of caller. Bodies are valid, so each answer comes from the access
    /// rules and never from validation. A student reaches only their own attempts; the group's teacher everyone's.
    /// </summary>
    public sealed class QuizAccessTests : QuizTestBase
    {
        private Guid _endedId;
        private Guid _runningId;

        public QuizAccessTests(IntegrationTestFixture fixture)
            : base(fixture)
        {
        }

        /// <summary>Member endpoints are the student's own; the others are the teacher's.</summary>
        private static readonly (string Name, string Method, string Path, bool Member, HttpStatusCode Success)[] _endpoints =
        [
            ("GET quiz", "GET", "", false, HttpStatusCode.OK),
            ("PUT quiz", "PUT", "", false, HttpStatusCode.OK),
            ("GET results", "GET", "/results", false, HttpStatusCode.OK),
            ("GET student's attempt", "GET", "/attempts/{ended}", false, HttpStatusCode.OK),
            ("GET my quiz", "GET", "", true, HttpStatusCode.OK),
            ("POST attempt", "POST", "/attempts", true, HttpStatusCode.OK),
            ("PUT answers", "PUT", "/attempts/{running}/answers", true, HttpStatusCode.NoContent),
            ("POST submit", "POST", "/attempts/{running}/submit", true, HttpStatusCode.OK),
            ("GET my attempt", "GET", "/attempts/{ended}", true, HttpStatusCode.OK)
        ];

        public static TheoryData<string> Endpoints()
        {
            return new TheoryData<string>(_endpoints.Select(endpoint => endpoint.Name));
        }

        public static TheoryData<string> MemberEndpoints()
        {
            return new TheoryData<string>(_endpoints.Where(endpoint => endpoint.Member).Select(endpoint => endpoint.Name));
        }

        [Theory]
        [MemberData(nameof(Endpoints))]
        public async Task Endpoint_ShouldAnswerEveryKindOfCallerByTheRules(string name)
        {
            await GivenAttemptsAsync();
            var otherTeacher = await AddUserAsync("mwisniewski", Role.Teacher);
            var outsider = await AddUserAsync("pzielinski");
            var admin = await AddUserAsync("admin", Role.Admin);
            var endpoint = Find(name);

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

        [Theory]
        [InlineData("PUT answers")]
        [InlineData("POST submit")]
        [InlineData("GET my attempt")]
        public async Task AnotherStudentOfTheGroup_ShouldNotReachTheAttempt(string name)
        {
            await GivenAttemptsAsync();
            var classmate = await AddUserAsync("pzielinski");
            await AddGroupMemberAsync(Group, classmate);

            var response = await SendAsync(Find(name), classmate);

            (await response.ShouldBeProblemAsync(HttpStatusCode.NotFound)).Title().ShouldBe("Quiz.AttemptNotFound");
            (await GetMyQuizAsync()).Attempts.Count(attempt => attempt.SubmittedAt is null).ShouldBe(1);
        }

        [Theory]
        [MemberData(nameof(MemberEndpoints))]
        public async Task HiddenQuiz_ShouldNotExistForAStudent(string name)
        {
            await GivenAttemptsAsync();
            (await SendAsAsync(Teacher, HttpMethod.Patch, $"{CourseUrl}/activities/{QuizId}", new { hidden = true }))
                .StatusCode.ShouldBe(HttpStatusCode.OK);

            var response = await SendAsync(Find(name), Student);

            (await response.ShouldBeProblemAsync(HttpStatusCode.NotFound)).Title().ShouldBe("Courses.ActivityNotFound");
            (await GetSetupAsync()).AttemptCount.ShouldBe(2);
        }

        [Theory]
        [MemberData(nameof(Endpoints))]
        public async Task ArchivedGroup_ShouldAllowReadingButNoChange(string name)
        {
            await GivenAttemptsAsync();
            await ArchiveGroupAsync();
            var endpoint = Find(name);

            var response = await SendAsync(endpoint, endpoint.Member ? Student : Teacher);

            if (endpoint.Method == "GET")
            {
                response.StatusCode.ShouldBe(HttpStatusCode.OK);
            }
            else
            {
                (await response.ShouldBeProblemAsync(HttpStatusCode.Conflict)).Title().ShouldBe("Groups.Archived");
            }
        }

        [Fact]
        public async Task AnotherKindOfActivity_ShouldBeNotFound()
        {
            await GivenEmptyQuizAsync();
            var page = await CreatePageAsync(SectionId, "Strona");

            var asTeacher = await SendAsAsync(Teacher, HttpMethod.Get, QuizUrl(page.Id));
            var asStudent = await SendAsAsync(Student, HttpMethod.Get, $"/api/core/me/quizzes/{page.Id}");
            var missing = await SendAsAsync(Student, HttpMethod.Get, $"/api/core/me/quizzes/{Guid.NewGuid()}");

            (await asTeacher.ShouldBeProblemAsync(HttpStatusCode.NotFound)).Title().ShouldBe("Courses.ActivityNotFound");
            (await asStudent.ShouldBeProblemAsync(HttpStatusCode.NotFound)).Title().ShouldBe("Courses.ActivityNotFound");
            (await missing.ShouldBeProblemAsync(HttpStatusCode.NotFound)).Title().ShouldBe("Courses.ActivityNotFound");
        }

        /// <summary>An ended and a running attempt of the student.</summary>
        private async Task GivenAttemptsAsync()
        {
            await GivenQuizAsync();
            _endedId = (await TakeAsync("4")).Attempts.Single().Id;
            _runningId = (await StartAsync()).Attempt.Id;
        }

        private static (string Name, string Method, string Path, bool Member, HttpStatusCode Success) Find(string name)
        {
            return _endpoints.Single(item => item.Name == name);
        }

        private Task<HttpResponseMessage> SendAsync(
            (string Name, string Method, string Path, bool Member, HttpStatusCode Success) endpoint,
            User? caller)
        {
            var url = (endpoint.Member ? MyUrl : SetupUrl) + endpoint.Path
                .Replace("{ended}", _endedId.ToString())
                .Replace("{running}", _runningId.ToString());
            object? body = endpoint.Name switch
            {
                "PUT quiz" => Settings(),
                "PUT answers" or "POST submit" => new { answers = new Dictionary<string, string[]>() },
                _ => null
            };
            var method = new HttpMethod(endpoint.Method);

            if (caller is not null)
            {
                return SendAsAsync(caller, method, url, body);
            }

            return Client.SendAsync(new HttpRequestMessage(method, url)
            {
                Content = body is null ? null : JsonContent.Create(body)
            });
        }
    }
}
