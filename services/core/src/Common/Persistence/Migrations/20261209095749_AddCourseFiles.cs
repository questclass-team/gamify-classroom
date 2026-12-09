using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace QuestClass.Core.Common.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddCourseFiles : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<double>(
                name: "banner_focus_x",
                schema: "core",
                table: "courses",
                type: "double precision",
                nullable: false,
                defaultValue: 0.5);

            migrationBuilder.AddColumn<double>(
                name: "banner_focus_y",
                schema: "core",
                table: "courses",
                type: "double precision",
                nullable: false,
                defaultValue: 0.5);

            migrationBuilder.AddColumn<string>(
                name: "banner_key",
                schema: "core",
                table: "courses",
                type: "character varying(64)",
                maxLength: 64,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "file_content_type",
                schema: "core",
                table: "course_activities",
                type: "character varying(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "file_key",
                schema: "core",
                table: "course_activities",
                type: "character varying(64)",
                maxLength: 64,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "file_name",
                schema: "core",
                table: "course_activities",
                type: "character varying(255)",
                maxLength: 255,
                nullable: true);

            migrationBuilder.AddColumn<long>(
                name: "file_size",
                schema: "core",
                table: "course_activities",
                type: "bigint",
                nullable: true);

            migrationBuilder.AddCheckConstraint(
                name: "ck_courses_banner_focus",
                schema: "core",
                table: "courses",
                sql: "banner_focus_x BETWEEN 0 AND 1 AND banner_focus_y BETWEEN 0 AND 1");

            migrationBuilder.AddCheckConstraint(
                name: "ck_course_activities_file",
                schema: "core",
                table: "course_activities",
                sql: "(kind = 'file') = (file_key IS NOT NULL)");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "ck_courses_banner_focus",
                schema: "core",
                table: "courses");

            migrationBuilder.DropCheckConstraint(
                name: "ck_course_activities_file",
                schema: "core",
                table: "course_activities");

            migrationBuilder.DropColumn(
                name: "banner_focus_x",
                schema: "core",
                table: "courses");

            migrationBuilder.DropColumn(
                name: "banner_focus_y",
                schema: "core",
                table: "courses");

            migrationBuilder.DropColumn(
                name: "banner_key",
                schema: "core",
                table: "courses");

            migrationBuilder.DropColumn(
                name: "file_content_type",
                schema: "core",
                table: "course_activities");

            migrationBuilder.DropColumn(
                name: "file_key",
                schema: "core",
                table: "course_activities");

            migrationBuilder.DropColumn(
                name: "file_name",
                schema: "core",
                table: "course_activities");

            migrationBuilder.DropColumn(
                name: "file_size",
                schema: "core",
                table: "course_activities");
        }
    }
}
