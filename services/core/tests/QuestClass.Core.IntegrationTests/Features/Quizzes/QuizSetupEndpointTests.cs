using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.IntegrationTests.Infrastructure;
using Shouldly;

namespace QuestClass.Core.IntegrationTests.Features.Quizzes
{
    /// <summary>The quiz as a course activity and its editor: settings, questions and when they are locked.</summary>
    public sealed class QuizSetupEndpointTests : QuizTestBase
    {
        public QuizSetupEndpointTests(IntegrationTestFixture fixture)
            : base(fixture)
        {
        }

        [Fact]
        public async Task Create_ShouldMakeAnEmptyOpenQuizAndIgnoreFieldsOfOtherKinds()
        {
            await GivenEmptyQuizAsync();

            var activity = await CreateActivityAsync(
                SectionId,
                new { kind = "quiz", title = " Test ", body = "Treść", dueAt = DateTimeOffset.UtcNow, maxPoints = 5, lateAllowed = true });

            (activity.Kind, activity.Title, activity.Body, activity.LateAllowed).ShouldBe(("quiz", "Test", null, null));
            activity.DueAt.ShouldBeNull();
            activity.MaxPoints.ShouldBe(0);
            activity.Quiz.ShouldBe(new CourseQuizResponse(null, null, 1, "best", "immediately", 0));
            activity.SubmissionCounts.ShouldBe(new SubmissionCountsResponse(Students: 1, Submitted: 0, Graded: 0));
            (await GetSetupAsync()).Questions.ShouldBeEmpty();
        }

        [Fact]
        public async Task Save_ShouldStoreTheSettingsAndTheQuestionsInOrder()
        {
            await GivenEmptyQuizAsync();
            var opensAt = new DateTimeOffset(2026, 12, 16, 8, 0, 0, TimeSpan.Zero);
            var closesAt = opensAt.AddDays(7);

            var saved = await SaveQuizAsync(Settings(2, 20, "last", "afterClose", opensAt, closesAt, Questions()));

            var quiz = saved.Quiz;
            (quiz.OpensAt, quiz.ClosesAt, quiz.TimeLimitMinutes, quiz.AttemptsAllowed, quiz.Grading, quiz.Reveal)
                .ShouldBe((opensAt, closesAt, 20, 2, "last", "afterClose"));
            (quiz.MaxPoints, quiz.AttemptCount).ShouldBe((MaxPoints, 0));
            quiz.Questions.Select(question => (question.Type, question.Prompt, question.Points))
                .ShouldBe([("single", "Ile to 2 + 2?", 2), ("multiple", "Które są parzyste?", 3)]);
            quiz.Questions[1].Options.Select(option => (option.Text, option.Correct))
                .ShouldBe([("2", true), ("5", false), ("6", true)]);

            saved.Activity.Quiz.ShouldBe(new CourseQuizResponse(opensAt, 20, 2, "last", "afterClose", 2));
            (saved.Activity.DueAt, saved.Activity.MaxPoints).ShouldBe((closesAt, MaxPoints));
            ShouldBeSameJson(await GetSetupAsync(), quiz);
            (await QuizInCourseAsync(Student)).Quiz.ShouldBe(saved.Activity.Quiz);
        }

        [Fact]
        public async Task Save_WithTimesInAnotherZone_ShouldStoreTheSameMoment()
        {
            await GivenEmptyQuizAsync();
            var closesAt = new DateTimeOffset(2026, 12, 20, 23, 59, 0, TimeSpan.FromHours(1));

            (await SaveQuizAsync(Settings(opensAt: closesAt.AddDays(-1), closesAt: closesAt))).Quiz.ClosesAt.ShouldBe(closesAt);
        }

        [Fact]
        public async Task Save_ShouldTrimTextsAndReplaceAllTheQuestions()
        {
            await GivenQuizAsync();
            var before = await GetSetupAsync();

            var saved = await SaveQuizAsync(Settings(questions: new[]
            {
                new
                {
                    type = "single",
                    prompt = "  Nowe pytanie \n",
                    points = 0.5,
                    options = new[] { new { text = " tak ", correct = true }, new { text = "nie", correct = false } }
                }
            }));

            var question = saved.Quiz.Questions.ShouldHaveSingleItem();
            (question.Prompt, question.Points, question.Options[0].Text).ShouldBe(("Nowe pytanie", 0.5m, "tak"));
            before.Questions.ShouldAllBe(item => item.Id != question.Id);
            saved.Quiz.MaxPoints.ShouldBe(0.5m);
            (await GetSetupAsync()).Questions.ShouldHaveSingleItem().Id.ShouldBe(question.Id);
        }

        [Fact]
        public async Task Save_WithoutQuestions_ShouldKeepThem()
        {
            await GivenQuizAsync();
            var before = await GetSetupAsync();

            var saved = await SaveQuizAsync(Settings(attemptsAllowed: 5));

            saved.Quiz.AttemptsAllowed.ShouldBe(5);
            ShouldBeSameJson(saved.Quiz.Questions, before.Questions);
            (saved.Quiz.MaxPoints, saved.Activity.Quiz!.QuestionCount).ShouldBe((MaxPoints, 2));
        }

        [Fact]
        public async Task Save_WithNoQuestions_ShouldEmptyTheQuiz()
        {
            await GivenQuizAsync();

            var saved = await SaveQuizAsync(Settings(questions: Array.Empty<object>()));

            saved.Quiz.Questions.ShouldBeEmpty();
            (saved.Quiz.MaxPoints, saved.Activity.Quiz!.QuestionCount).ShouldBe((0, 0));
        }

        [Fact]
        public async Task Save_OnceTheQuizHasAnAttempt_ShouldLockTheQuestionsButNotTheSettings()
        {
            await GivenQuizAsync();
            await StartAsync();

            var withQuestions = await SendAsAsync(Teacher, HttpMethod.Put, SetupUrl, Settings(questions: Questions()));
            var settingsOnly = await SaveQuizAsync(Settings(attemptsAllowed: 7, grading: "last"));

            (await withQuestions.ShouldBeProblemAsync(HttpStatusCode.Conflict)).Title().ShouldBe("Quiz.HasAttempts");
            (settingsOnly.Quiz.AttemptsAllowed, settingsOnly.Quiz.Grading, settingsOnly.Quiz.AttemptCount)
                .ShouldBe((7, "last", 1));
            settingsOnly.Quiz.Questions.Count.ShouldBe(2);
        }

        [Theory]
        [InlineData("""{"grading":"best","reveal":"immediately"}""", "AttemptsAllowed")]
        [InlineData("""{"attemptsAllowed":1,"grading":"best","reveal":"afterClose"}""", "Reveal")]
        [InlineData("""{"attemptsAllowed":1,"grading":"best","reveal":"never","opensAt":"2026-12-17T10:00:00Z","closesAt":"2026-12-16T10:00:00Z"}""", "ClosesAt")]
        [InlineData("""{"attemptsAllowed":1,"grading":"best","reveal":"never","questions":[{"type":"single","prompt":"Pytanie","points":1,"options":[{"text":"a","correct":true}]}]}""", "Questions[0].Options")]
        [InlineData("""{"attemptsAllowed":1,"grading":"best","reveal":"never","questions":[{"type":"single","prompt":"Pytanie","points":1,"options":[{"text":"a"},{"text":"b"}]}]}""", "Questions[0].Correct")]
        public async Task Save_WithInvalidFields_ShouldReturnTheErrorUnderTheFieldAndChangeNothing(string json, string field)
        {
            await GivenQuizAsync();

            var response = await SendAsAsync(
                Teacher,
                HttpMethod.Put,
                SetupUrl,
                new StringContent(json, Encoding.UTF8, "application/json"));

            var problem = await response.ShouldBeProblemAsync(HttpStatusCode.BadRequest);
            problem.GetProperty("errors").EnumerateObject().ShouldHaveSingleItem().Name.ShouldBe(field);
            (await GetSetupAsync()).Questions.Count.ShouldBe(2);
        }

        [Fact]
        public async Task Patch_ShouldRenameTheQuizButLeaveItsSettingsToTheEditor()
        {
            var closesAt = new DateTimeOffset(2026, 12, 31, 12, 0, 0, TimeSpan.Zero);
            await GivenQuizAsync(closesAt: closesAt);

            var activity = await ReadAsync<CourseActivityResponse>(await SendAsAsync(
                Teacher,
                HttpMethod.Patch,
                $"{CourseUrl}/activities/{QuizId}",
                new { title = "Nowy tytuł", dueAt = closesAt.AddDays(1), maxPoints = 50 }));

            (activity.Title, activity.DueAt, activity.MaxPoints).ShouldBe(("Nowy tytuł", closesAt, MaxPoints));
        }

        [Fact]
        public async Task Delete_ShouldDeleteTheQuizWithItsAttemptsAndKeepThePointsInGame()
        {
            await GivenQuizAsync();
            await TakeAsync("4");

            (await SendAsAsync(Teacher, HttpMethod.Delete, $"{CourseUrl}/activities/{QuizId}"))
                .StatusCode.ShouldBe(HttpStatusCode.NoContent);

            (await SendAsAsync(Teacher, HttpMethod.Get, SetupUrl)).StatusCode.ShouldBe(HttpStatusCode.NotFound);
            Game.Recorded.ShouldHaveSingleItem();
        }

        [Fact]
        public async Task Responses_ShouldHaveTheShapeTheFrontendExpects()
        {
            await GivenQuizAsync();
            var sheet = await ReadAsync<JsonElement>(await TryStartAsync(), HttpStatusCode.Created);
            var attemptId = sheet.GetProperty("attempt").GetProperty("id").GetGuid();
            var submitted = await ReadAsync<JsonElement>(await SendAsAsync(
                Student,
                HttpMethod.Post,
                AttemptUrl(attemptId, "/submit"),
                new { answers = new Dictionary<string, string[]>() }));
            var review = await ReadAsync<JsonElement>(await SendAsAsync(Student, HttpMethod.Get, AttemptUrl(attemptId)));
            var results = await ReadAsync<JsonElement>(await SendAsAsync(Teacher, HttpMethod.Get, $"{SetupUrl}/results"));
            var saved = await ReadAsync<JsonElement>(await SendAsAsync(Teacher, HttpMethod.Put, SetupUrl, Settings()));
            string[] attempt = ["id", "number", "startedAt", "deadline", "submittedAt", "points", "timedOut"];

            Names(sheet).ShouldBe(["attempt", "questions", "answers"]);
            Names(sheet.GetProperty("attempt")).ShouldBe(attempt);
            Names(sheet.GetProperty("questions")[0]).ShouldBe(["id", "type", "prompt", "points", "options"]);
            Names(sheet.GetProperty("questions")[0].GetProperty("options")[0]).ShouldBe(["id", "text"]);
            Names(submitted).ShouldBe(["activityId", "maxPoints", "score", "attempts", "reviewAvailable", "reviewFrom"]);
            Names(submitted.GetProperty("attempts")[0]).ShouldBe(attempt);
            Names(review).ShouldBe(["attempt", "studentName", "maxPoints", "questions"]);
            Names(review.GetProperty("questions")[0])
                .ShouldBe(["id", "type", "prompt", "points", "options", "selected", "awarded"]);
            Names(review.GetProperty("questions")[0].GetProperty("options")[0]).ShouldBe(["id", "text", "correct"]);
            Names(results).ShouldBe(["maxPoints", "grading", "students"]);
            Names(results.GetProperty("students")[0]).ShouldBe(["studentId", "displayName", "score", "attempts"]);
            Names(saved).ShouldBe(["activity", "quiz"]);
            Names(saved.GetProperty("quiz")).ShouldBe([
                "activityId", "opensAt", "closesAt", "timeLimitMinutes", "attemptsAllowed", "grading", "reveal",
                "questions", "maxPoints", "attemptCount"
            ]);
            Names(saved.GetProperty("activity").GetProperty("quiz")).ShouldBe([
                "opensAt", "timeLimitMinutes", "attemptsAllowed", "grading", "reveal", "questionCount"
            ]);
        }

        private static void ShouldBeSameJson<T>(T actual, T expected)
        {
            JsonElement.DeepEquals(JsonSerializer.SerializeToElement(actual), JsonSerializer.SerializeToElement(expected))
                .ShouldBeTrue();
        }

        private static string[] Names(JsonElement element)
        {
            return element.EnumerateObject().Select(property => property.Name).ToArray();
        }
    }
}
